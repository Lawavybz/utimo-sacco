import { useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    BarChart2,
    CheckCircle2,
    Clock,
    FileText,
    Save,
    Send,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const DOCUMENTS = [
    { name: "Certified 6-Month M-Pesa & Bank Statement.pdf", status: "Verified" },
    { name: "Employer Payslip (Oct – Dec 2026).pdf", status: "Verified" },
    { name: "Guarantor #2 Signed Consent Form", status: "Pending" },
];

export default function LoanAppraisalDetailPage() {
    const [notes, setNotes] = useState(
        "Member has maintained consistent monthly deposits of KSh 12,000+ for 34 consecutive months and repaid two previous facilities without arrears. Recommend approval subject to Guarantor #2 signed consent."
    );
    const [feedback, setFeedback] = useState("");

    const handleSave = () => setFeedback("Appraisal draft saved successfully.");
    const handleSubmit = () =>
        setFeedback("Recommendation submitted to the Credit Committee queue.");

    return (
        <StaffLayout
            title="Appraisal: APP-2026-0891"
            icon={BarChart2}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Appraisal Queue" },
            ]}
            headerActions={
                <Link
                    to="/admin/loans/applications"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Queue
                </Link>
            }
        >
            <div className="space-y-5">
                {feedback && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-4 py-3 text-xs font-medium text-[#00210A] sm:text-sm dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        {feedback}
                    </div>
                )}

                {/* Applicant Summary Header Card */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                                    Grace Wanjiku Mwangi
                                </h2>
                                <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#001D32] dark:bg-sky-950/70 dark:text-sky-300">
                                    Under Appraisal
                                </span>
                            </div>
                            <p className="mt-1 text-xs text-[#475569] sm:text-sm dark:text-[#95ACD4]">
                                Member No:{" "}
                                <span className="tabular-nums font-medium">UTM-01042</span>{" "}
                                &middot; Group: Nairobi Teachers &middot; Assigned Officer:
                                Samuel Kiprop
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() =>
                                    setFeedback("Information request sent to member.")
                                }
                                className="rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                Request Information
                            </button>
                            <button
                                type="button"
                                onClick={handleSave}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <Save className="h-3.5 w-3.5" />
                                Save Appraisal
                            </button>
                            <button
                                type="button"
                                onClick={handleSubmit}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004395]"
                            >
                                <Send className="h-3.5 w-3.5" />
                                Submit Recommendation
                            </button>
                        </div>
                    </div>
                </section>

                {/* Main 2-column Appraisal Layout */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* LEFT: Loan terms, History, Docs, Officer Notes */}
                    <div className="space-y-5 lg:col-span-7">
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <h3 className="mb-4 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Requested Loan Terms
                            </h3>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                {[
                                    { label: "Principal", value: "KSh 450,000" },
                                    { label: "Product", value: "Development" },
                                    { label: "Tenor & Rate", value: "24 mo · 12%" },
                                    { label: "Est. Installment", value: "KSh 21,180/mo" },
                                ].map((item) => (
                                    <div
                                        key={item.label}
                                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-white/10 dark:bg-[#183152]"
                                    >
                                        <p className="text-[11px] text-[#475569] dark:text-[#95ACD4]">
                                            {item.label}
                                        </p>
                                        <p className="tabular-nums mt-1 text-sm font-bold text-[#0F294A] dark:text-white">
                                            {item.value}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                    Member Savings &amp; Repayment History
                                </h3>
                                <span className="text-xs font-semibold text-[#006D30] dark:text-emerald-400">
                                    3&times; Savings Limit Eligible
                                </span>
                            </div>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Savings Balance
                                    </p>
                                    <p className="tabular-nums mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                        KSh 485,200
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Share Capital
                                    </p>
                                    <p className="tabular-nums mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                        KSh 120,000
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Prior Loans Repaid
                                    </p>
                                    <p className="tabular-nums mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                        2 / 2 On Time
                                    </p>
                                </div>
                            </div>
                        </section>

                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <h3 className="mb-3 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Supporting Documents
                            </h3>
                            <ul className="space-y-2.5">
                                {DOCUMENTS.map((doc) => (
                                    <li
                                        key={doc.name}
                                        className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs sm:text-[13px] dark:border-white/10 dark:bg-[#183152]"
                                    >
                                        <span className="flex min-w-0 items-center gap-2.5 font-medium text-[#0F294A] dark:text-[#EBF1FF]">
                                            <FileText className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                            <span className="truncate">{doc.name}</span>
                                        </span>
                                        <span
                                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${doc.status === "Verified"
                                                    ? "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300"
                                                    : "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300"
                                                }`}
                                        >
                                            {doc.status === "Verified" ? (
                                                <CheckCircle2 className="h-3 w-3" />
                                            ) : (
                                                <Clock className="h-3 w-3" />
                                            )}
                                            {doc.status}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <h3 className="mb-3 text-sm font-semibold text-[#0F294A] sm:text-base dark:text-white">
                                Credit Officer Appraisal Notes
                            </h3>
                            <textarea
                                rows={4}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </section>
                    </div>

                    {/* RIGHT: Staff-Only ML Risk Assessment Panel */}
                    <aside className="lg:col-span-5">
                        <div className="sticky top-20 rounded-xl border-2 border-[#1D5BB8]/40 bg-white p-5 shadow-sm dark:border-[#60A5FA]/40 dark:bg-[#0F294A]">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F294A] dark:text-white">
                                        <BarChart2 className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                                        Risk Assessment
                                    </h3>
                                    <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                        Staff-only internal risk estimate
                                    </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-[#E6F0FA] px-2.5 py-1 text-[10px] font-semibold text-[#002E6A] dark:bg-[#183152] dark:text-[#60A5FA]">
                                    Decision Support Only
                                </span>
                            </div>

                            <div className="mt-4 rounded-lg bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#475569] dark:bg-[#183152] dark:text-[#C8D6EE]">
                                This ML prediction is an advisory estimate only and is{" "}
                                <strong className="text-[#0F294A] dark:text-white">not</strong>{" "}
                                an automated lending decision. Credit officers and the committee
                                hold full decision authority.
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-3">
                                <div className="rounded-xl border border-[#E2E8F0] p-3.5 dark:border-white/10">
                                    <p className="text-[11px] font-medium text-[#475569] dark:text-[#95ACD4]">
                                        Est. Default Probability
                                    </p>
                                    <p className="tabular-nums mt-1 text-2xl font-bold text-[#0F294A] dark:text-white">
                                        14.2%
                                    </p>
                                </div>
                                <div className="rounded-xl bg-[#DCFCE7] p-3.5 dark:bg-emerald-950/70">
                                    <p className="text-[11px] font-medium text-[#00210A] dark:text-emerald-200">
                                        Risk Tier
                                    </p>
                                    <p className="mt-1 text-xl font-bold text-[#006D30] dark:text-emerald-400">
                                        Low Risk
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[#FEF3C7] p-3.5 text-xs text-[#331200] dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B4500] dark:text-amber-400" />
                                <div>
                                    <p className="font-semibold">Input Data Notice</p>
                                    <p className="mt-0.5 opacity-90">
                                        CRB external bureau score is 42 days old (stale). Guarantor
                                        #2 income verification is missing.
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4 space-y-3 text-xs">
                                <div>
                                    <p className="mb-1.5 font-semibold text-[#006D30] dark:text-emerald-400">
                                        Key Protective Factors (SHAP)
                                    </p>
                                    <ul className="list-disc space-y-1 pl-4 text-[#475569] dark:text-[#C8D6EE]">
                                        <li>
                                            34 months uninterrupted savings streak (KSh 485,200)
                                        </li>
                                        <li>Zero late payments across 2 prior SACCO loans</li>
                                        <li>
                                            Debt-to-income ratio at 24% (below 35% policy cap)
                                        </li>
                                    </ul>
                                </div>
                                <div>
                                    <p className="mb-1.5 font-semibold text-[#9B4500] dark:text-amber-400">
                                        Key Risk Factors (SHAP)
                                    </p>
                                    <ul className="list-disc space-y-1 pl-4 text-[#475569] dark:text-[#C8D6EE]">
                                        <li>
                                            Second guarantor consent &amp; payslip not yet uploaded
                                        </li>
                                        <li>CRB bureau refresh older than 30 days</li>
                                    </ul>
                                </div>
                            </div>

                            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-[11px] text-[#64748B] dark:border-white/10 dark:text-[#95ACD4]">
                                <span className="tabular-nums">
                                    Assessed: 25 Dec 2026, 08:15
                                </span>
                                <span className="font-medium">Model: Utimo-PD v2.4</span>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>
        </StaffLayout>
    );
}