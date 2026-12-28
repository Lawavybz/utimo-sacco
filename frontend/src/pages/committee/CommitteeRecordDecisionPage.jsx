import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    ArrowLeft,
    CheckCircle2,
    SlidersHorizontal,
    XCircle,
    RotateCcw,
    ShieldAlert,
    Lock,
    RefreshCw,
} from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import CommitteeCaseTabs from "../../components/CommitteeCaseTabs";
import { apiRequest, getDisplayUser, getStoredUser } from "../../api/client";

const DECISION_OPTIONS = [
    {
        id: "APPROVED",
        vote: "APPROVE",
        label: "Approve",
        desc: "Approve requested terms as submitted.",
        icon: CheckCircle2,
        activeClasses:
            "border-[#006D30] bg-[#DCFCE7]/50 text-[#00210A] dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-200",
    },
    {
        id: "ADJUSTED",
        vote: "ADJUST",
        label: "Adjust Loan Terms",
        desc: "Approve with modified principal, tenure, or conditions.",
        icon: SlidersHorizontal,
        activeClasses:
            "border-[#1D5BB8] bg-[#E6F0FA] text-[#002E6A] dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200",
    },
    {
        id: "DECLINED",
        vote: "DECLINE",
        label: "Decline",
        desc: "Reject this loan application with documented rationale.",
        icon: XCircle,
        activeClasses:
            "border-[#BF0715] bg-[#FEE2E2]/60 text-[#93000B] dark:border-red-500 dark:bg-red-950/40 dark:text-red-200",
    },
    {
        id: "RETURNED_FOR_CLARIFICATION",
        vote: null,
        label: "Return for Clarification",
        desc: "Send back to the Credit Officer for updated records or checks.",
        icon: RotateCcw,
        activeClasses:
            "border-[#9B4500] bg-[#FEF3C7]/70 text-[#331200] dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-200",
    },
];

const REC_TO_OUTCOME = {
    RECOMMEND_APPROVAL: "APPROVED",
    RECOMMEND_ADJUSTMENT: "ADJUSTED",
    RECOMMEND_DECLINE: "DECLINED",
    RETURN_FOR_INFORMATION: "RETURNED_FOR_CLARIFICATION",
};

function formatCurrency(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
    }
    return `KSh ${Math.round(Number(value)).toLocaleString("en-KE")}`;
}

function formatEnumLabel(val) {
    if (!val) return "—";
    return String(val)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatRiskScore(risk) {
    if (!risk || risk.default_probability === null || risk.default_probability === undefined) {
        return "Not scored";
    }
    const pct = `${(Number(risk.default_probability) * 100).toFixed(1)}%`;
    return risk.risk_tier ? `${pct} (${formatEnumLabel(risk.risk_tier)})` : pct;
}

function formatDecisionCode(result) {
    const year = new Date().getFullYear();
    const padded = String(result?.committee_decision_id ?? 0).padStart(4, "0");
    return `DEC-${year}-${padded}`;
}

export default function CommitteeRecordDecisionPage() {
    const { id } = useParams();
    const displayUser = getDisplayUser({
        name: "Committee Member",
        role: "Credit Committee",
        initials: "CC",
    });
    const storedUser = getStoredUser() || {};
    const committeeStaffId = storedUser.staff_number || storedUser.staff_code || "";

    const [caseData, setCaseData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [decision, setDecision] = useState("APPROVED");
    const [approvedAmount, setApprovedAmount] = useState("");
    const [approvedTerm, setApprovedTerm] = useState("12");
    const [conditions, setConditions] = useState("");
    const [internalReason, setInternalReason] = useState("");
    const [memberExplanation, setMemberExplanation] = useState("");
    const [confirmed, setConfirmed] = useState(false);

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [result, setResult] = useState(null);

    const loadCase = useCallback(async () => {
        if (!id) {
            setLoadError("Missing application reference.");
            setLoading(false);
            return;
        }
        setLoading(true);
        setLoadError("");
        try {
            const data = await apiRequest(
                `/api/committee/cases/${encodeURIComponent(id)}`
            );
            setCaseData(data || null);

            const app = data?.application;
            const latestAppraisal = data?.appraisals?.[0] || null;
            const mappedOutcome =
                REC_TO_OUTCOME[String(latestAppraisal?.recommendation || "").toUpperCase()] ||
                "APPROVED";

            setDecision(mappedOutcome);
            if (mappedOutcome === "ADJUSTED" && latestAppraisal?.recommended_amount) {
                setApprovedAmount(String(latestAppraisal.recommended_amount));
            } else if (app?.requested_amount) {
                setApprovedAmount(String(app.requested_amount));
            }
            const defaultTerm =
                mappedOutcome === "ADJUSTED" && latestAppraisal?.recommended_term_months
                    ? latestAppraisal.recommended_term_months
                    : app?.requested_term_months || 12;
            setApprovedTerm(String(defaultTerm));
            setConditions(latestAppraisal?.conditions || "");
        } catch (err) {
            setLoadError(err?.message || "Failed to load loan application case.");
            setCaseData(null);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        loadCase();
    }, [loadCase]);

    const app = caseData?.application || null;
    const member = caseData?.member || null;
    const latestAppraisal = caseData?.appraisals?.[0] || null;
    const risk = caseData?.latest_risk_assessment || null;
    const displayId = app?.application_number || id || "";

    const activeOption = DECISION_OPTIONS.find((opt) => opt.id === decision);
    const showTerms = decision === "APPROVED" || decision === "ADJUSTED";

    const termOptions = useMemo(() => {
        const set = new Set([6, 12, 18, 24, 36, 48]);
        if (app?.requested_term_months) set.add(Number(app.requested_term_months));
        if (latestAppraisal?.recommended_term_months) {
            set.add(Number(latestAppraisal.recommended_term_months));
        }
        return Array.from(set).sort((a, b) => a - b);
    }, [app?.requested_term_months, latestAppraisal?.recommended_term_months]);

    const handleSelectOutcome = (optId) => {
        setDecision(optId);
        setSubmitError("");
        if (optId === "APPROVED" && app?.requested_amount) {
            setApprovedAmount(String(app.requested_amount));
            if (app.requested_term_months) {
                setApprovedTerm(String(app.requested_term_months));
            }
        } else if (optId === "ADJUSTED") {
            const suggested =
                latestAppraisal?.recommended_amount ?? app?.requested_amount ?? "";
            if (suggested !== "") setApprovedAmount(String(suggested));
            const suggestedTerm =
                latestAppraisal?.recommended_term_months ??
                app?.requested_term_months ??
                12;
            setApprovedTerm(String(suggestedTerm));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");

        const trimmedReason = internalReason.trim();
        if (trimmedReason.length < 5) {
            setSubmitError(
                "Please enter an internal decision reason (at least 5 characters)."
            );
            return;
        }

        if (showTerms) {
            const amt = Number(approvedAmount);
            const termNum = Number(approvedTerm);
            if (!Number.isFinite(amt) || amt <= 0) {
                setSubmitError("Please enter a valid approved loan amount greater than 0.");
                return;
            }
            if (!Number.isInteger(termNum) || termNum <= 0) {
                setSubmitError("Please select a valid approved loan term.");
                return;
            }
        }

        if (!confirmed) {
            setSubmitError(
                "Please confirm that you have reviewed the case file and understand this decision is immutable."
            );
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                outcome: decision,
                approved_amount: showTerms ? Number(approvedAmount) : null,
                approved_term_months: showTerms ? Number(approvedTerm) : null,
                conditions: showTerms ? conditions.trim() || null : null,
                internal_reason: trimmedReason,
                member_explanation: memberExplanation.trim() || null,
                vote: activeOption?.vote || null,
            };

            const res = await apiRequest(
                `/api/committee/cases/${encodeURIComponent(displayId)}/decision`,
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                }
            );
            setResult(res);
            window.dispatchEvent(new Event("utimo:committee-counts-updated"));
        } catch (err) {
            setSubmitError(err?.message || "Failed to record committee decision.");
        } finally {
            setSubmitting(false);
        }
    };

    // Confirmation screen after successful submission
    if (result) {
        return (
            <CommitteeLayout
                title="Decision Recorded"
                breadcrumbs={[
                    { label: "Committee Dashboard", path: "/committee" },
                    { label: "Decision Queue", path: "/committee/queue" },
                    { label: displayId },
                ]}
            >
                <div className="mb-5">
                    <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                        Decision Recorded · {displayId}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {member?.full_name} ({member?.member_number}) · {app?.product_name}
                    </p>
                </div>

                <CommitteeCaseTabs caseId={displayId} />

                <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-8 text-center shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                        <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h3 className="text-xl font-bold text-[#0F294A] dark:text-white">
                        Committee Decision Saved
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                        Your decision of{" "}
                        <span className="font-semibold text-[#0F294A] dark:text-white">
                            {activeOption?.label}
                        </span>{" "}
                        for{" "}
                        <span className="font-semibold tabular-nums">{displayId}</span>{" "}
                        ({formatDecisionCode(result)} · Round {result.decision_round}) has
                        been permanently logged under your committee credentials (
                        {displayUser.name}
                        {committeeStaffId ? ` · ${committeeStaffId}` : ""}).
                    </p>

                    {(showTerms || result.loan_number) && (
                        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-4 rounded-lg border border-slate-200 bg-[#F8FAFC] px-5 py-3 text-sm dark:border-slate-700 dark:bg-slate-800">
                            {result.loan_number && (
                                <span>
                                    Loan Account:{" "}
                                    <strong className="tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                        {result.loan_number}
                                    </strong>
                                </span>
                            )}
                            {showTerms && (
                                <>
                                    <span>
                                        Approved Amount:{" "}
                                        <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                            {formatCurrency(approvedAmount)}
                                        </strong>
                                    </span>
                                    <span>
                                        Tenure:{" "}
                                        <strong className="text-[#0F294A] dark:text-white">
                                            {approvedTerm} Months
                                        </strong>
                                    </span>
                                </>
                            )}
                        </div>
                    )}

                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <Link
                            to="/committee/history"
                            className="rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#004395]"
                        >
                            View Decision History
                        </Link>
                        <Link
                            to="/committee/queue"
                            className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Return to Pending Queue
                        </Link>
                    </div>
                </div>
            </CommitteeLayout>
        );
    }

    return (
        <CommitteeLayout
            title="Record Decision"
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Decision Queue", path: "/committee/queue" },
                { label: displayId || "Case", path: `/committee/cases/${displayId}` },
                { label: "Record Decision" },
            ]}
        >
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
                    onClick={loadCase}
                    disabled={loading}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            </div>

            {loading ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    Loading case details...
                </div>
            ) : loadError || !app || !member ? (
                <div className="rounded-xl border border-red-200 bg-[#FEE2E2]/60 px-6 py-6 text-sm text-[#BF0715] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                    {loadError || "Loan application case could not be loaded."}
                </div>
            ) : (
                <>
                    <div className="mb-5">
                        <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                            Record Committee Decision · {displayId}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {member.full_name} ({member.member_number}) · {app.product_name} ·
                            Requested {formatCurrency(app.requested_amount)}
                        </p>
                    </div>

                    <CommitteeCaseTabs caseId={displayId} />

                    <form
                        onSubmit={handleSubmit}
                        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
                    >
                        {/* Left 2 Columns: Decision Form */}
                        <div className="space-y-6 lg:col-span-2">
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    1. Select Decision
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    Choose the formal Credit Committee outcome for this
                                    application.
                                </p>

                                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    {DECISION_OPTIONS.map((opt) => {
                                        const Icon = opt.icon;
                                        const isSelected = decision === opt.id;
                                        return (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => handleSelectOutcome(opt.id)}
                                                className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 text-left transition-all ${isSelected
                                                        ? opt.activeClasses
                                                        : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                                                    }`}
                                            >
                                                <Icon className="mt-0.5 h-5 w-5 shrink-0" />
                                                <div>
                                                    <p className="text-sm font-semibold">
                                                        {opt.label}
                                                    </p>
                                                    <p className="mt-0.5 text-xs opacity-80">
                                                        {opt.desc}
                                                    </p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>

                            <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    2. Terms, Conditions &amp; Rationale
                                </h3>

                                {showTerms && (
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                                Approved Amount (KSh)
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                step="1"
                                                value={approvedAmount}
                                                onChange={(e) => {
                                                    setApprovedAmount(e.target.value);
                                                    setSubmitError("");
                                                }}
                                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                                Approved Term
                                            </label>
                                            <select
                                                value={approvedTerm}
                                                onChange={(e) => setApprovedTerm(e.target.value)}
                                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                            >
                                                {termOptions.map((months) => (
                                                    <option key={months} value={String(months)}>
                                                        {months} Months
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                )}

                                {showTerms && (
                                    <div>
                                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                            Approval Conditions{" "}
                                            <span className="font-normal text-slate-500">
                                                (Optional)
                                            </span>
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={conditions}
                                            onChange={(e) => setConditions(e.target.value)}
                                            placeholder="Enter any disbursement or repayment conditions..."
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                        />
                                    </div>
                                )}

                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Internal Decision Reason{" "}
                                        <span className="text-[#BF0715]">* (Required)</span>
                                    </label>
                                    <textarea
                                        rows={4}
                                        value={internalReason}
                                        onChange={(e) => {
                                            setInternalReason(e.target.value);
                                            setSubmitError("");
                                        }}
                                        placeholder="Document the committee's internal rationale for this decision (audit log only, minimum 5 characters)..."
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Message to Member{" "}
                                        <span className="font-normal text-slate-500">
                                            (Optional — Member-Safe Notice)
                                        </span>
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={memberExplanation}
                                        onChange={(e) => setMemberExplanation(e.target.value)}
                                        placeholder="Plain-language notice shown to the member. Do not include ML risk scores, default probabilities, or internal notes."
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>

                                {submitError && (
                                    <div className="flex items-start gap-2 rounded-lg bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#BF0715] dark:bg-red-950/40 dark:text-red-300">
                                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                                        <span>{submitError}</span>
                                    </div>
                                )}
                            </section>
                        </div>

                        {/* Right Column: Decision Review Summary */}
                        <div>
                            <section className="sticky top-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Decision Review Summary
                                    </h3>
                                    <Lock className="h-4 w-4 text-slate-400" />
                                </div>

                                <dl className="mt-4 space-y-3 text-sm">
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            Application
                                        </dt>
                                        <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {displayId}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            Member
                                        </dt>
                                        <dd className="text-right font-medium text-[#0F294A] dark:text-white">
                                            {member.full_name}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            Requested
                                        </dt>
                                        <dd className="font-medium tabular-nums text-slate-700 dark:text-slate-300">
                                            {formatCurrency(app.requested_amount)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            Officer Rec.
                                        </dt>
                                        <dd className="font-medium tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                            {latestAppraisal?.recommended_amount
                                                ? formatCurrency(
                                                    latestAppraisal.recommended_amount
                                                )
                                                : latestAppraisal?.recommendation
                                                    ? formatEnumLabel(latestAppraisal.recommendation)
                                                    : "—"}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            ML Risk Score
                                        </dt>
                                        <dd className="font-medium tabular-nums text-[#9B4500] dark:text-amber-300">
                                            {formatRiskScore(risk)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                                        <dt className="text-slate-500 dark:text-slate-400">
                                            Selected Outcome
                                        </dt>
                                        <dd className="font-bold text-[#0F294A] dark:text-white">
                                            {activeOption?.label}
                                        </dd>
                                    </div>
                                    {showTerms && (
                                        <>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-slate-500 dark:text-slate-400">
                                                    Final Amount
                                                </dt>
                                                <dd className="font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                                    {formatCurrency(approvedAmount)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-slate-500 dark:text-slate-400">
                                                    Term
                                                </dt>
                                                <dd className="font-semibold text-[#0F294A] dark:text-white">
                                                    {approvedTerm} Months
                                                </dd>
                                            </div>
                                        </>
                                    )}
                                </dl>

                                <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                                    <input
                                        type="checkbox"
                                        checked={confirmed}
                                        onChange={(e) => {
                                            setConfirmed(e.target.checked);
                                            setSubmitError("");
                                        }}
                                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D5BB8] focus:ring-[#1D5BB8]"
                                    />
                                    <span>
                                        I confirm that I have reviewed the read-only appraisal
                                        and risk summary. I understand this recorded decision is
                                        immutable once submitted.
                                    </span>
                                </label>

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="mt-5 w-full cursor-pointer rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {submitting
                                        ? "Recording Decision..."
                                        : "Confirm & Record Decision"}
                                </button>
                            </section>
                        </div>
                    </form>
                </>
            )}
        </CommitteeLayout>
    );
}