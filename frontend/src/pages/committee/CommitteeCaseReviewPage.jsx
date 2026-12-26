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
    Car,
} from "lucide-react";
import PageHeader from "../../components/PageHeader";
import CommitteeCaseTabs from "../../components/CommitteeCaseTabs";
import CommitteeLayout from "../../components/CommitteeLayout";

const CASES = {
    "APP-2026-0852": {
        id: "APP-2026-0852",
        memberName: "Peter Kamau Njoroge",
        memberId: "UTM-00642",
        route: "Route 105",
        status: "Awaiting Review",
        officerRec: "Adjust to KSh 520,000",
        product: "Development Loan",
        term: "36 Months",
        submittedDate: "14 Dec 2026",
        toCommitteeDate: "23 Dec 2026",
        requestedAmount: "KSh 600,000",
        recommendedAmount: "KSh 520,000",
        purpose:
            "Engine overhaul, PSV body refurbishment, and working capital reserve for matatu unit KDL 204P operating along Route 105.",
        verifiedAsOf: "26 Dec 2026",
        financials: [
            { label: "Savings (Posted)", value: "KSh 540,000" },
            { label: "Share Capital", value: "KSh 150,000" },
            { label: "Active Loans", value: "KSh 0" },
            { label: "Historical Arrears", value: "KSh 0" },
            { label: "Avg. Monthly Contributions", value: "KSh 28,500" },
        ],
        priorLoanNote:
            "Previous loan LN-2024-0118 (KSh 300,000) was repaid on schedule with zero arrears in Oct 2025.",
        policyChecks: [
            {
                title: "3x Savings Multiplier",
                detail: "Maximum eligible KSh 1,620,000 against KSh 540,000 savings.",
                status: "Verified · Pass",
                tone: "success",
            },
            {
                title: "Debt Service Ratio (DSR)",
                detail: "42% at KSh 600,000 requested / 36% at KSh 520,000 recommended.",
                status: "Policy Cap 40%",
                tone: "warning",
            },
            {
                title: "Logbook & PSV Insurance (KDL 204P)",
                detail: "Original logbook copy and active comprehensive PSV cover verified.",
                status: "Verified",
                tone: "success",
            },
            {
                title: "Guarantor #1 & #2 Signed Consents",
                detail: "Both guarantors hold sufficient unencumbered deposits and signed consents.",
                status: "Verified",
                tone: "success",
            },
        ],
        appraisal: {
            officer: "Daniel Kiprop (CR-014)",
            submittedAt: "23 Dec 2026",
            recommendation: "Recommend Adjustment: KSh 520,000 over 36 Months",
            evidenceSummary:
                "Member demonstrates consistent daily Route 105 remittance discipline over 28 months and cleared prior loan LN-2024-0118 without missed installments. Adjusting the principal from KSh 600,000 to KSh 520,000 brings the projected Debt Service Ratio within the 40% SACCO policy threshold (36%).",
            conditions: [
                "Maintain active daily Route 105 check-off standing order until full repayment.",
                "Keep valid comprehensive PSV insurance cover on KDL 204P through loan maturity.",
            ],
        },
    },
};

export default function CommitteeCaseReviewPage() {
    const { id } = useParams();
    const caseData = CASES[id] || CASES["APP-2026-0852"];
    const displayId = id || caseData.id;

    return (
        <CommitteeLayout title="Case Review">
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
                    title={`${caseData.memberName} (${caseData.memberId})`}
                    subtitle={`${displayId} · ${caseData.product} · ${caseData.term} · Submitted ${caseData.submittedDate} · To Committee ${caseData.toCommitteeDate}`}
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <Link
                                to={`/committee/cases/${displayId}/risk`}
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                            >
                                View Risk Summary
                            </Link>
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

                {/* Top Key Figures Banner */}
                <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Case Status
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                            <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300">
                                {caseData.status}
                            </span>
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Requested Amount
                        </p>
                        <p className="mt-1.5 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                            {caseData.requestedAmount}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Officer Recommendation
                        </p>
                        <p className="mt-1.5 text-sm font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                            {caseData.officerRec}
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Assigned Route / Collateral
                        </p>
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F294A] dark:text-slate-100">
                            <Car className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                            {caseData.route} · KDL 204P
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    {/* Left 2 Columns */}
                    <div className="space-y-6 lg:col-span-2">
                        {/* Member Financial History */}
                        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="h-5 w-5 text-[#1D5BB8] dark:text-blue-400" />
                                    <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                        Member Financial History
                                    </h2>
                                </div>
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                                    <Calendar className="h-3.5 w-3.5" />
                                    Verified as of {caseData.verifiedAsOf}
                                </span>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                                {caseData.financials.map((item) => (
                                    <div
                                        key={item.label}
                                        className="rounded-lg bg-[#F8FAFC] p-3 border border-slate-100 dark:bg-slate-800/60 dark:border-slate-800"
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
                                {caseData.priorLoanNote}
                            </div>

                            <div className="mt-4">
                                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Stated Loan Purpose
                                </h3>
                                <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                                    {caseData.purpose}
                                </p>
                            </div>
                        </section>

                        {/* Policy Checks & Supporting Documents */}
                        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                                <FileCheck2 className="h-5 w-5 text-[#1D5BB8] dark:text-blue-400" />
                                <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    Policy Checks &amp; Supporting Documents
                                </h2>
                            </div>

                            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                                {caseData.policyChecks.map((check) => {
                                    const isWarning = check.tone === "warning";
                                    return (
                                        <div
                                            key={check.title}
                                            className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                                        >
                                            <div className="flex items-start gap-3">
                                                {isWarning ? (
                                                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#9B4500] dark:text-amber-400" />
                                                ) : (
                                                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006D30] dark:text-emerald-400" />
                                                )}
                                                <div>
                                                    <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                        {check.title}
                                                    </p>
                                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                                        {check.detail}
                                                    </p>
                                                </div>
                                            </div>
                                            <span
                                                className={`inline-flex shrink-0 items-center self-start rounded-full px-2.5 py-0.5 text-xs font-semibold sm:self-center ${isWarning
                                                    ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                    : "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                    }`}
                                            >
                                                {check.status}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    </div>

                    {/* Right Column: Read-Only Credit Officer Appraisal */}
                    <div className="space-y-6">
                        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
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

                            <div className="mt-4 space-y-4">
                                <div>
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Appraising Officer
                                    </p>
                                    <p className="mt-0.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                        {caseData.appraisal.officer}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Submitted {caseData.appraisal.submittedAt}
                                    </p>
                                </div>

                                <div className="rounded-lg border border-blue-200 bg-[#E6F0FA] p-3.5 dark:border-blue-900/50 dark:bg-blue-950/30">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#002E6A] dark:text-blue-300">
                                        Submitted Recommendation
                                    </p>
                                    <p className="mt-1 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                                        {caseData.appraisal.recommendation}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Evidence Summary
                                    </p>
                                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                                        {caseData.appraisal.evidenceSummary}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Proposed Conditions
                                    </p>
                                    <ul className="mt-2 space-y-2">
                                        {caseData.appraisal.conditions.map((cond) => (
                                            <li
                                                key={cond}
                                                className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                                            >
                                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                                <span>{cond}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>

                            <div className="mt-5 rounded-lg bg-[#F8FAFC] p-3 text-[11px] text-slate-500 border border-slate-200 dark:bg-slate-800/50 dark:border-slate-700 dark:text-slate-400">
                                Credit Officer appraisals are locked upon escalation and cannot be
                                modified by committee members.
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </CommitteeLayout>
    );
}