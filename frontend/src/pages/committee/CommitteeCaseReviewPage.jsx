import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    AlertTriangle,
    Lock,
    ShieldCheck,
    UserCheck,
    FileCheck2,
    Calendar,
    Percent,
    RefreshCw,
    Users,
} from "lucide-react";
import CommitteeCaseTabs from "../../components/CommitteeCaseTabs";
import CommitteeLayout from "../../components/CommitteeLayout";
import { apiRequest } from "../../api/client";

const APP_STATUS_META = {
    AWAITING_COMMITTEE: {
        label: "Awaiting Review",
        className:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    },
    RETURNED_FOR_APPRAISAL: {
        label: "Returned for Clarification",
        className:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    },
    APPROVED: {
        label: "Approved",
        className:
            "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
    },
    ADJUSTED: {
        label: "Adjusted",
        className:
            "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
    },
    DECLINED: {
        label: "Declined",
        className:
            "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
    },
    SUBMITTED: {
        label: "Submitted",
        className:
            "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
    },
    UNDER_REVIEW: {
        label: "Under Review",
        className:
            "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300",
    },
    MORE_INFO_NEEDED: {
        label: "More Info Needed",
        className:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    },
};

const REC_LABELS = {
    RECOMMEND_APPROVAL: "Recommend Approval",
    RECOMMEND_ADJUSTMENT: "Recommend Adjustment",
    RECOMMEND_DECLINE: "Recommend Decline",
    RETURN_FOR_INFORMATION: "Return for Information",
};

function formatCurrency(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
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

function formatEnumLabel(val) {
    if (!val) return "—";
    return String(val)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatRecommendationShort(appraisal) {
    if (!appraisal) return "Pending Appraisal";
    const rec = String(appraisal.recommendation || "").toUpperCase();
    if (rec === "RECOMMEND_ADJUSTMENT" && appraisal.recommended_amount) {
        return `Adjust to ${formatCurrency(appraisal.recommended_amount)}`;
    }
    return REC_LABELS[rec] || formatEnumLabel(rec);
}

function formatRecommendationBanner(appraisal) {
    if (!appraisal) return "No appraisal submitted yet.";
    const label =
        REC_LABELS[String(appraisal.recommendation || "").toUpperCase()] ||
        formatEnumLabel(appraisal.recommendation);
    if (appraisal.recommended_amount && appraisal.recommended_term_months) {
        return `${label}: ${formatCurrency(appraisal.recommended_amount)} over ${appraisal.recommended_term_months} Months`;
    }
    if (appraisal.recommended_amount) {
        return `${label}: ${formatCurrency(appraisal.recommended_amount)}`;
    }
    return label;
}

function splitConditions(raw) {
    if (!raw) return [];
    return String(raw)
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*•]\s*/, "").trim())
        .filter(Boolean);
}

function getDocBadge(status) {
    const s = String(status || "").toUpperCase();
    if (s === "VERIFIED" || s === "APPROVED") {
        return {
            label: formatEnumLabel(s),
            tone: "success",
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
        };
    }
    if (s === "REJECTED") {
        return {
            label: "Rejected",
            tone: "danger",
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
        };
    }
    return {
        label: formatEnumLabel(s || "PENDING"),
        tone: "warning",
        className:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    };
}

export default function CommitteeCaseReviewPage() {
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
                setError(err?.message || "Failed to load loan application case.");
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
    const guarantors = caseData?.guarantors || [];
    const documents = caseData?.documents || [];
    const appraisals = caseData?.appraisals || [];
    const latestAppraisal = appraisals[0] || null;

    const displayId = app?.application_number || id || "";

    const statusMeta = useMemo(() => {
        const key = String(app?.status || "").toUpperCase();
        return (
            APP_STATUS_META[key] || {
                label: formatEnumLabel(key || "Pending"),
                className:
                    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
            }
        );
    }, [app?.status]);

    const multiplier = Number(app?.maximum_savings_multiplier || 0);
    const normalSavings = Number(member?.normal_savings || 0);
    const maxEligible = normalSavings * multiplier;
    const requestedAmount = Number(app?.requested_amount || 0);
    const multiplierPass =
        multiplier > 0 && normalSavings > 0 ? requestedAmount <= maxEligible : null;

    const requiredGuarantors = Number(app?.required_guarantor_count || 0);
    const acceptedGuarantors = guarantors.filter(
        (g) => String(g.status || "").toUpperCase() === "ACCEPTED"
    ).length;
    const guarantorsPass =
        requiredGuarantors > 0 ? acceptedGuarantors >= requiredGuarantors : true;

    const financials = [
        {
            label: "Savings (Posted)",
            value: member ? formatCurrency(member.normal_savings) : "—",
        },
        {
            label: "Share Capital",
            value: member ? formatCurrency(member.share_capital) : "—",
        },
        {
            label: "Active Loan Balance",
            value: member ? formatCurrency(member.active_loan_balance) : "—",
        },
        {
            label: "Monthly Income",
            value:
                app?.declared_monthly_income !== null &&
                    app?.declared_monthly_income !== undefined
                    ? formatCurrency(app.declared_monthly_income)
                    : "—",
        },
        {
            label:
                multiplier > 0 ? `Max Eligible (${multiplier}x)` : "Max Eligible",
            value: multiplier > 0 ? formatCurrency(maxEligible) : "—",
        },
    ];

    const conditionsList = splitConditions(latestAppraisal?.conditions);

    return (
        <CommitteeLayout
            title="Case Review"
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Decision Queue", path: "/committee/queue" },
                { label: displayId || "Case Review" },
            ]}
        >
            <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <Link
                        to="/committee/queue"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Pending Queue
                    </Link>

                    <button
                        type="button"
                        onClick={() => loadCase({ isRefresh: true })}
                        disabled={loading || refreshing}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <RefreshCw
                            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                </div>

                {loading ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        Loading case review package...
                    </div>
                ) : error || !app || !member ? (
                    <div className="rounded-xl border border-red-200 bg-[#FEE2E2]/60 px-6 py-6 text-sm text-[#BF0715] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                        {error || "Loan application case could not be loaded."}
                    </div>
                ) : (
                    <>
                        {/* Case Header */}
                        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                                    {member.full_name} ({member.member_number})
                                </h2>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {app.application_number} · {app.product_name} ·{" "}
                                    {app.requested_term_months} Months · Submitted{" "}
                                    {formatDate(app.submitted_at)}
                                    {latestAppraisal?.submitted_at
                                        ? ` · Appraised ${formatDate(latestAppraisal.submitted_at)}`
                                        : ""}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <Link
                                    to={`/committee/cases/${displayId}/risk`}
                                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                >
                                    View Risk Summary
                                </Link>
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

                        {/* Top Key Figures Banner */}
                        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Case Status
                                </p>
                                <div className="mt-2 flex items-center gap-2">
                                    <span
                                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusMeta.className}`}
                                    >
                                        {statusMeta.label}
                                    </span>
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Requested Amount
                                </p>
                                <p className="mt-1.5 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                    {formatCurrency(app.requested_amount)}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Officer Recommendation
                                </p>
                                <p className="mt-1.5 text-sm font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                    {formatRecommendationShort(latestAppraisal)}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Product Rate &amp; Schedule
                                </p>
                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F294A] dark:text-slate-100">
                                    <Percent className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                                    {app.annual_interest_rate}% ·{" "}
                                    {formatEnumLabel(app.repayment_frequency)}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                            {/* Left 2 Columns */}
                            <div className="space-y-6 lg:col-span-2">
                                {/* Member Financial History */}
                                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                                        <div className="flex items-center gap-2">
                                            <ShieldCheck className="h-5 w-5 text-[#1D5BB8] dark:text-blue-400" />
                                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                                Member Financial History
                                            </h2>
                                        </div>
                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            <Calendar className="h-3.5 w-3.5" />
                                            Updated {formatDate(app.updated_at)}
                                        </span>
                                    </div>

                                    <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                                        {financials.map((item) => (
                                            <div
                                                key={item.label}
                                                className="rounded-lg border border-slate-100 bg-[#F8FAFC] p-3 dark:border-slate-800 dark:bg-slate-800/60"
                                            >
                                                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                    {item.label}
                                                </p>
                                                <p className="mt-1 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                                                    {item.value}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="mt-4 rounded-lg bg-[#E6F0FA] px-4 py-3 text-xs text-[#002E6A] dark:bg-blue-950/40 dark:text-blue-200">
                                        Member status:{" "}
                                        <strong>{formatEnumLabel(member.status)}</strong> · Joined{" "}
                                        {formatDate(member.joined_on)} · Active loans:{" "}
                                        <strong>{member.active_loan_count}</strong>
                                        {app.income_source
                                            ? ` · Declared income source: ${app.income_source}`
                                            : ""}
                                    </div>

                                    <div className="mt-4">
                                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            Stated Loan Purpose
                                        </h3>
                                        <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                                            {app.purpose_details ||
                                                formatEnumLabel(app.purpose_code) ||
                                                "No loan purpose details provided."}
                                        </p>
                                    </div>
                                </section>

                                {/* Policy Checks, Guarantors & Supporting Documents */}
                                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-center gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                                        <FileCheck2 className="h-5 w-5 text-[#1D5BB8] dark:text-blue-400" />
                                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                            Policy Checks &amp; Supporting Documents
                                        </h2>
                                    </div>

                                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                                        {/* Savings Multiplier Check */}
                                        <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                            <div className="flex items-start gap-3">
                                                {multiplierPass === false ? (
                                                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9B4500] dark:text-amber-400" />
                                                ) : (
                                                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30] dark:text-emerald-400" />
                                                )}
                                                <div>
                                                    <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                        {multiplier > 0
                                                            ? `${multiplier}x Savings Multiplier`
                                                            : "Savings Multiplier"}
                                                    </p>
                                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                                        Maximum eligible{" "}
                                                        {formatCurrency(maxEligible)} against{" "}
                                                        {formatCurrency(normalSavings)} posted
                                                        savings.
                                                    </p>
                                                </div>
                                            </div>
                                            <span
                                                className={`inline-flex shrink-0 items-center self-start rounded-full px-2.5 py-0.5 text-xs font-semibold sm:self-center ${multiplierPass === false
                                                        ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                        : "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                    }`}
                                            >
                                                {multiplierPass === false
                                                    ? "Exceeds Cap"
                                                    : multiplierPass === true
                                                        ? "Verified · Pass"
                                                        : "Check Manually"}
                                            </span>
                                        </div>

                                        {/* Guarantor Coverage Check */}
                                        <div className="py-3.5">
                                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="flex items-start gap-3">
                                                    {guarantorsPass ? (
                                                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30] dark:text-emerald-400" />
                                                    ) : (
                                                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9B4500] dark:text-amber-400" />
                                                    )}
                                                    <div>
                                                        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                                            <Users className="h-4 w-4 text-slate-400" />
                                                            Guarantor Consents
                                                        </p>
                                                        <p className="text-xs text-slate-600 dark:text-slate-400">
                                                            {acceptedGuarantors} of{" "}
                                                            {requiredGuarantors || guarantors.length}{" "}
                                                            required guarantors have accepted.
                                                        </p>
                                                    </div>
                                                </div>
                                                <span
                                                    className={`inline-flex shrink-0 items-center self-start rounded-full px-2.5 py-0.5 text-xs font-semibold sm:self-center ${guarantorsPass
                                                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                            : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                        }`}
                                                >
                                                    {acceptedGuarantors}/
                                                    {requiredGuarantors || guarantors.length}{" "}
                                                    Accepted
                                                </span>
                                            </div>
                                            {guarantors.length > 0 ? (
                                                <div className="mt-2.5 grid grid-cols-1 gap-2 pl-8 sm:grid-cols-2">
                                                    {guarantors.map((g) => (
                                                        <div
                                                            key={g.id}
                                                            className="flex items-center justify-between rounded-lg border border-slate-100 bg-[#F8FAFC] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                                                        >
                                                            <div>
                                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                                    {g.full_name}
                                                                </p>
                                                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                    {g.member_number}
                                                                    {g.guarantee_amount
                                                                        ? ` · ${formatCurrency(g.guarantee_amount)}`
                                                                        : ""}
                                                                </p>
                                                            </div>
                                                            <span
                                                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${String(g.status).toUpperCase() ===
                                                                        "ACCEPTED"
                                                                        ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                        : String(g.status).toUpperCase() ===
                                                                            "DECLINED"
                                                                            ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                                                            : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                                    }`}
                                                            >
                                                                {formatEnumLabel(g.status)}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : null}
                                        </div>

                                        {/* Uploaded Supporting Documents */}
                                        {documents.length === 0 ? (
                                            <div className="py-3.5 text-xs text-slate-500 dark:text-slate-400">
                                                No supporting documents uploaded for this
                                                application yet.
                                            </div>
                                        ) : (
                                            documents.map((doc) => {
                                                const badge = getDocBadge(doc.verification_status);
                                                return (
                                                    <div
                                                        key={doc.loan_application_document_id}
                                                        className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            {badge.tone === "success" ? (
                                                                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30] dark:text-emerald-400" />
                                                            ) : (
                                                                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9B4500] dark:text-amber-400" />
                                                            )}
                                                            <div>
                                                                <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                                    {formatEnumLabel(
                                                                        doc.document_type
                                                                    )}
                                                                </p>
                                                                <p className="text-xs text-slate-600 dark:text-slate-400">
                                                                    {doc.original_filename}
                                                                    {doc.uploaded_at
                                                                        ? ` · Uploaded ${formatDate(doc.uploaded_at)}`
                                                                        : ""}
                                                                </p>
                                                                {doc.review_note ? (
                                                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                                        Note: {doc.review_note}
                                                                    </p>
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                        <span
                                                            className={`inline-flex shrink-0 items-center self-start rounded-full px-2.5 py-0.5 text-xs font-semibold sm:self-center ${badge.className}`}
                                                        >
                                                            {badge.label}
                                                        </span>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </section>
                            </div>

                            {/* Right Column: Read-Only Credit Officer Appraisal */}
                            <div className="space-y-6">
                                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                                        <div className="flex items-center gap-2">
                                            <UserCheck className="h-5 w-5 text-[#1D5BB8] dark:text-blue-400" />
                                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                                Officer Appraisal
                                            </h2>
                                        </div>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155] dark:bg-slate-800 dark:text-slate-300">
                                            <Lock className="h-3 w-3" />
                                            Read-Only
                                        </span>
                                    </div>

                                    {latestAppraisal ? (
                                        <div className="mt-4 space-y-4">
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                    Appraising Officer
                                                </p>
                                                <p className="mt-0.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                                    {latestAppraisal.officer_name ||
                                                        app.assigned_officer_name ||
                                                        "Credit Officer"}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    Submitted{" "}
                                                    {formatDate(
                                                        latestAppraisal.submitted_at ||
                                                        latestAppraisal.created_at
                                                    )}{" "}
                                                    · Version {latestAppraisal.version_number}
                                                </p>
                                            </div>

                                            <div className="rounded-lg border border-blue-200 bg-[#E6F0FA] p-3.5 dark:border-blue-900/50 dark:bg-blue-950/30">
                                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#002E6A] dark:text-blue-300">
                                                    Submitted Recommendation
                                                </p>
                                                <p className="mt-1 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                                                    {formatRecommendationBanner(latestAppraisal)}
                                                </p>
                                            </div>

                                            <div>
                                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                                    Evidence Summary
                                                </p>
                                                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                                                    {latestAppraisal.evidence_summary ||
                                                        "No evidence summary provided."}
                                                </p>
                                            </div>

                                            {latestAppraisal.policy_notes ? (
                                                <div>
                                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                                        Eligibility &amp; Policy Notes
                                                    </p>
                                                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                                        {latestAppraisal.policy_notes}
                                                    </p>
                                                </div>
                                            ) : null}

                                            {latestAppraisal.model_difference_reason ? (
                                                <div>
                                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                                        Model Difference Reason
                                                    </p>
                                                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                                        {latestAppraisal.model_difference_reason}
                                                    </p>
                                                </div>
                                            ) : null}

                                            {conditionsList.length > 0 ? (
                                                <div>
                                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                                        Proposed Conditions
                                                    </p>
                                                    <ul className="mt-2 space-y-2">
                                                        {conditionsList.map((cond, idx) => (
                                                            <li
                                                                key={`${idx}-${cond}`}
                                                                className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                                                            >
                                                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                                                <span>{cond}</span>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                                            No Credit Officer appraisal has been submitted for this
                                            application yet.
                                        </p>
                                    )}

                                    <div className="mt-5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                                        Credit Officer appraisals are locked upon escalation and
                                        cannot be modified by committee members.
                                    </div>
                                </section>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </CommitteeLayout>
    );
}