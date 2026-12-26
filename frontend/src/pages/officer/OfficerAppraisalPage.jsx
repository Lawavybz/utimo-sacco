import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, FileEdit, Save, Send } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";

export default function OfficerAppraisalPage() {
    const { id = "APP-2026-0891" } = useParams();

    const [evidence, setEvidence] = useState(
        "Member has 45 months of continuous savings (KSh 485,200) and zero arrears on LN-2025-0284. Bank statement and repair quote verified; Guarantor #2 consent form still pending."
    );
    const [policyNotes, setPolicyNotes] = useState(
        "Meets 3× savings multiplier. Combined debt service ratio is 38% (within 40% cap) if adjusted to KSh 420,000."
    );
    const [recommendation, setRecommendation] = useState("Recommend Adjustment");
    const [recommendedAmount, setRecommendedAmount] = useState("420000");
    const [recommendedTerm, setRecommendedTerm] = useState("24 Months");
    const [reason, setReason] = useState(
        "Adjusting principal from KSh 450,000 to KSh 420,000 aligns monthly installment with Route 105 daily check-off cashflow and keeps DSR within policy."
    );
    const [conditions, setConditions] = useState(
        "Disbursement subject to receiving signed Guarantor #2 consent form and verified PSV Insurance Certificate."
    );
    const [acknowledged, setAcknowledged] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const handleSaveDraft = () => {
        setFeedback({
            type: "draft",
            text: `Appraisal draft saved for ${id} (${recommendation}, KSh ${Number(
                recommendedAmount || 0
            ).toLocaleString()}).`,
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!acknowledged) {
            setFeedback({
                type: "error",
                text: "Please tick the acknowledgement box before submitting to the Credit Committee.",
            });
            return;
        }
        setFeedback({
            type: "success",
            text: `Appraisal for ${id} submitted to the Credit Committee queue as version v1.0.`,
        });
    };

    return (
        <OfficerLayout
            title="Appraisal & Recommendation"
            icon={FileEdit}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: id, path: `/officer/applications/${id}` },
                { label: "Appraisal", path: `/officer/applications/${id}/appraisal` },
            ]}
            headerActions={
                <Link
                    to={`/officer/applications/${id}/request-info`}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                >
                    Request More Info
                </Link>
            }
        >
            <div className="space-y-5">
                <OfficerAppTabs appId={id} />

                {feedback && (
                    <div
                        className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${feedback.type === "success"
                                ? "border-green-200 bg-green-50 text-[#006D30] dark:border-green-900/50 dark:bg-green-950/40 dark:text-green-300"
                                : feedback.type === "error"
                                    ? "border-red-200 bg-red-50 text-[#93000B] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                                    : "border-sky-200 bg-sky-50 text-[#006399] dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-300"
                            }`}
                    >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{feedback.text}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Write-up Form */}
                    <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                            <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Officer Appraisal Write-Up
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Your recommendation goes to the Credit Committee for final decision.
                            </p>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Summary of Evidence
                            </label>
                            <textarea
                                rows={3}
                                value={evidence}
                                onChange={(e) => setEvidence(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Eligibility & Policy Check Notes
                            </label>
                            <textarea
                                rows={2}
                                value={policyNotes}
                                onChange={(e) => setPolicyNotes(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                    Recommended Action
                                </label>
                                <select
                                    value={recommendation}
                                    onChange={(e) => setRecommendation(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                                >
                                    <option>Recommend Approval</option>
                                    <option>Recommend Adjustment</option>
                                    <option>Recommend Decline</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                    Recommended Amount (KSh)
                                </label>
                                <input
                                    type="number"
                                    value={recommendedAmount}
                                    onChange={(e) => setRecommendedAmount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                    Recommended Term
                                </label>
                                <select
                                    value={recommendedTerm}
                                    onChange={(e) => setRecommendedTerm(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                                >
                                    <option>12 Months</option>
                                    <option>18 Months</option>
                                    <option>24 Months</option>
                                    <option>36 Months</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Reason & Supporting Notes
                            </label>
                            <textarea
                                rows={2}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Conditions for Committee Consideration
                            </label>
                            <textarea
                                rows={2}
                                value={conditions}
                                onChange={(e) => setConditions(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>
                    </section>

                    {/* Pre-Submission Review Sidebar */}
                    <aside className="lg:col-span-4 space-y-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Pre-Submission Review
                            </h3>

                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">Requested</span>
                                    <span className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh 450,000
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">Model Estimate</span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        11.4% PD · Cap 420,000
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">Data Quality</span>
                                    <span className="font-semibold text-[#9B4500] dark:text-amber-400">
                                        Incomplete
                                    </span>
                                </div>
                            </div>

                            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 p-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={acknowledged}
                                    onChange={(e) => setAcknowledged(e.target.checked)}
                                    className="mt-0.5 h-4 w-4 accent-[#1D5BB8]"
                                />
                                <span>
                                    I acknowledge the risk assessment is a decision-support estimate
                                    (incomplete input data) and that the Credit Committee holds final
                                    decision authority.
                                </span>
                            </label>

                            <div className="space-y-2">
                                <button
                                    type="submit"
                                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    Submit to Committee
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveDraft}
                                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    Save Draft
                                </button>
                                <Link
                                    to={`/officer/applications/${id}/request-info`}
                                    className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 transition-colors"
                                >
                                    Request More Information
                                </Link>
                            </div>
                        </div>
                    </aside>
                </form>
            </div>
        </OfficerLayout>
    );
}