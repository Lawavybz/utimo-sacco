import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    ArrowLeft,
    CheckCircle2,
    SlidersHorizontal,
    XCircle,
    RotateCcw,
    ShieldAlert,
    Lock,
} from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import PageHeader from "../../components/PageHeader";
import CommitteeCaseTabs from "../../components/CommitteeCaseTabs";

const DECISION_OPTIONS = [
    {
        id: "approve",
        label: "Approve",
        desc: "Approve requested terms as submitted.",
        icon: CheckCircle2,
        activeClasses:
            "border-[#006D30] bg-[#DCFCE7]/50 text-[#00210A] dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-200",
        requiresReason: false,
    },
    {
        id: "adjust",
        label: "Adjust Loan Terms",
        desc: "Approve with modified principal, tenure, or conditions.",
        icon: SlidersHorizontal,
        activeClasses:
            "border-[#1D5BB8] bg-[#E6F0FA] text-[#002E6A] dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200",
        requiresReason: true,
    },
    {
        id: "decline",
        label: "Decline",
        desc: "Reject this loan application with documented rationale.",
        icon: XCircle,
        activeClasses:
            "border-[#BF0715] bg-[#FEE2E2]/60 text-[#93000B] dark:border-red-500 dark:bg-red-950/40 dark:text-red-200",
        requiresReason: true,
    },
    {
        id: "return",
        label: "Return for Clarification",
        desc: "Send back to the Credit Officer for updated records or checks.",
        icon: RotateCcw,
        activeClasses:
            "border-[#9B4500] bg-[#FEF3C7]/70 text-[#331200] dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-200",
        requiresReason: true,
    },
];

export default function CommitteeRecordDecisionPage() {
    const { id } = useParams();
    const displayId = id || "APP-2026-0852";

    const [decision, setDecision] = useState("adjust");
    const [approvedAmount, setApprovedAmount] = useState("520000");
    const [approvedTerm, setApprovedTerm] = useState("36 Months");
    const [conditions, setConditions] = useState(
        "Maintain active daily Route 105 check-off standing order and comprehensive PSV insurance cover on KDL 204P through loan maturity."
    );
    const [reason, setReason] = useState(
        "Adjusted principal from KSh 600,000 to KSh 520,000 to keep projected Debt Service Ratio within the 40% SACCO policy cap (36%)."
    );
    const [confirmed, setConfirmed] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState("");

    const activeOption = DECISION_OPTIONS.find((opt) => opt.id === decision);
    const showTerms = decision === "approve" || decision === "adjust";

    const handleSubmit = (e) => {
        e.preventDefault();
        setError("");

        if (activeOption?.requiresReason && !reason.trim()) {
            setError("A written decision reason is required for this outcome.");
            return;
        }
        if (!confirmed) {
            setError(
                "Please confirm that you have reviewed the case file and understand this decision is immutable."
            );
            return;
        }
        setSubmitted(true);
    };

    // Return 1: Confirmation screen after submitting
    if (submitted) {
        return (
            <CommitteeLayout title="Decision Recorded">
                <PageHeader
                    title={`Decision Recorded · ${displayId}`}
                    subtitle="Peter Kamau Njoroge (UTM-00642) · Development Loan"
                />
                <CommitteeCaseTabs caseId={displayId} />

                <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-8 text-center shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                        <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                        Committee Decision Saved
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                        Your decision of{" "}
                        <span className="font-semibold text-[#0F294A] dark:text-white">
                            {activeOption?.label}
                        </span>{" "}
                        for <span className="font-semibold tabular-nums">{displayId}</span>{" "}
                        has been permanently logged under your committee credentials
                        (Margaret Muthoni · CC-003).
                    </p>
                    {showTerms && (
                        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-4 rounded-lg bg-[#F8FAFC] px-5 py-3 text-sm border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
                            <span>
                                Approved Amount:{" "}
                                <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                    KSh {Number(approvedAmount || 0).toLocaleString()}
                                </strong>
                            </span>
                            <span>
                                Tenure:{" "}
                                <strong className="text-[#0F294A] dark:text-white">
                                    {approvedTerm}
                                </strong>
                            </span>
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

    // Return 2: Main decision form
    return (
        <CommitteeLayout title="Record Decision">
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
                title={`Record Committee Decision · ${displayId}`}
                subtitle="Peter Kamau Njoroge (UTM-00642) · Development Loan · Requested KSh 600,000"
            />

            <CommitteeCaseTabs caseId={displayId} />

            <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 gap-6 lg:grid-cols-3"
            >
                {/* Left 2 Columns: Decision Form */}
                <div className="space-y-6 lg:col-span-2">
                    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            1. Select Decision
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Choose the formal Credit Committee outcome for this application.
                        </p>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {DECISION_OPTIONS.map((opt) => {
                                const Icon = opt.icon;
                                const isSelected = decision === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            setDecision(opt.id);
                                            if (opt.id === "approve") {
                                                setApprovedAmount("600000");
                                            } else if (opt.id === "adjust") {
                                                setApprovedAmount("520000");
                                            }
                                            setError("");
                                        }}
                                        className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${isSelected
                                                ? opt.activeClasses
                                                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                                            }`}
                                    >
                                        <Icon className="mt-0.5 h-5 w-5 shrink-0" />
                                        <div>
                                            <p className="text-sm font-semibold">{opt.label}</p>
                                            <p className="mt-0.5 text-xs opacity-80">{opt.desc}</p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-5">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            2. Terms, Conditions &amp; Rationale
                        </h2>

                        {showTerms && (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Approved Amount (KSh)
                                    </label>
                                    <input
                                        type="number"
                                        min="1000"
                                        step="1000"
                                        value={approvedAmount}
                                        onChange={(e) => setApprovedAmount(e.target.value)}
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
                                        <option>12 Months</option>
                                        <option>18 Months</option>
                                        <option>24 Months</option>
                                        <option>36 Months</option>
                                        <option>48 Months</option>
                                    </select>
                                </div>
                            </div>
                        )}

                        {showTerms && (
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Approval Conditions
                                </label>
                                <textarea
                                    rows={3}
                                    value={conditions}
                                    onChange={(e) => setConditions(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>
                        )}

                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Decision Reason{" "}
                                {activeOption?.requiresReason ? (
                                    <span className="text-[#BF0715]">* (Required)</span>
                                ) : (
                                    <span className="font-normal text-slate-500">(Optional)</span>
                                )}
                            </label>
                            <textarea
                                rows={4}
                                value={reason}
                                onChange={(e) => {
                                    setReason(e.target.value);
                                    setError("");
                                }}
                                placeholder="Document the committee's rationale for this decision..."
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>

                        {error && (
                            <div className="flex items-start gap-2 rounded-lg bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#BF0715] dark:bg-red-950/40 dark:text-red-300">
                                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}
                    </section>
                </div>

                {/* Right Column: Decision Review Summary */}
                <div>
                    <section className="sticky top-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Decision Review Summary
                            </h2>
                            <Lock className="h-4 w-4 text-slate-400" />
                        </div>

                        <dl className="mt-4 space-y-3 text-sm">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Application</dt>
                                <dd className="font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                    {displayId}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                                <dd className="font-medium text-[#0F294A] text-right dark:text-white">
                                    Peter Kamau Njoroge
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Requested</dt>
                                <dd className="font-medium tabular-nums text-slate-700 dark:text-slate-300">
                                    KSh 600,000
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Officer Rec.</dt>
                                <dd className="font-medium tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                    KSh 520,000
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">ML Risk Score</dt>
                                <dd className="font-medium tabular-nums text-[#9B4500] dark:text-amber-300">
                                    14.8% (Moderate)
                                </dd>
                            </div>
                            <div className="border-t border-slate-100 pt-3 flex justify-between gap-2 dark:border-slate-800">
                                <dt className="text-slate-500 dark:text-slate-400">Selected Outcome</dt>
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
                                            KSh {Number(approvedAmount || 0).toLocaleString()}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-slate-500 dark:text-slate-400">Term</dt>
                                        <dd className="font-semibold text-[#0F294A] dark:text-white">
                                            {approvedTerm}
                                        </dd>
                                    </div>
                                </>
                            )}
                        </dl>

                        <label className="mt-5 flex items-start gap-2.5 rounded-lg bg-[#F8FAFC] p-3 text-xs text-slate-700 border border-slate-200 cursor-pointer dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-300">
                            <input
                                type="checkbox"
                                checked={confirmed}
                                onChange={(e) => {
                                    setConfirmed(e.target.checked);
                                    setError("");
                                }}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D5BB8] focus:ring-[#1D5BB8]"
                            />
                            <span>
                                I confirm that I have reviewed the read-only appraisal and risk
                                summary. I understand this recorded decision is immutable once
                                submitted.
                            </span>
                        </label>

                        <button
                            type="submit"
                            className="mt-5 w-full rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer"
                        >
                            Confirm &amp; Record Decision
                        </button>
                    </section>
                </div>
            </form>
        </CommitteeLayout>
    );
}