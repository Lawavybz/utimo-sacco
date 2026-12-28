import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, FileEdit, Save, Send } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function labelToRecommendationCode(label) {
    if (label === "Recommend Approval") return "RECOMMEND_APPROVAL";
    if (label === "Recommend Decline") return "RECOMMEND_DECLINE";
    if (label === "Return for Information") return "RETURN_FOR_INFORMATION";
    return "RECOMMEND_ADJUSTMENT";
}

function codeToRecommendationLabel(code) {
    const val = String(code || "").toUpperCase();
    if (val === "RECOMMEND_APPROVAL" || val === "APPROVE") return "Recommend Approval";
    if (val === "RECOMMEND_DECLINE" || val === "DECLINE") return "Recommend Decline";
    if (val === "RETURN_FOR_INFORMATION") return "Return for Information";
    return "Recommend Adjustment";
}

function parseTermMonths(label) {
    const match = String(label || "").match(/\d+/);
    return match ? Number(match[0]) : 24;
}

export default function OfficerAppraisalPage() {
    const { id = "" } = useParams();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [application, setApplication] = useState(null);
    const [latestRisk, setLatestRisk] = useState(null);

    const [evidence, setEvidence] = useState("");
    const [policyNotes, setPolicyNotes] = useState("");
    const [recommendation, setRecommendation] = useState("Recommend Adjustment");
    const [recommendedAmount, setRecommendedAmount] = useState("");
    const [recommendedTerm, setRecommendedTerm] = useState("24 Months");
    const [reason, setReason] = useState("");
    const [conditions, setConditions] = useState("");
    const [acknowledged, setAcknowledged] = useState(false);
    const [feedback, setFeedback] = useState(null);

    const fetchContext = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest(`/api/officer/applications/${encodeURIComponent(id)}`);
            const app = data?.application || null;
            const risk = data?.latest_risk_assessment || null;
            const appraisals = Array.isArray(data?.appraisals) ? data.appraisals : [];
            const latestAppraisal = appraisals[0] || null;

            setApplication(app);
            setLatestRisk(risk);

            if (latestAppraisal) {
                setEvidence(latestAppraisal.evidence_summary || "");
                setPolicyNotes(latestAppraisal.policy_notes || "");
                setRecommendation(codeToRecommendationLabel(latestAppraisal.recommendation));
                setRecommendedAmount(
                    latestAppraisal.recommended_amount != null
                        ? String(latestAppraisal.recommended_amount)
                        : String(app?.requested_amount ?? "")
                );
                setRecommendedTerm(
                    latestAppraisal.recommended_term_months
                        ? `${latestAppraisal.recommended_term_months} Months`
                        : `${app?.requested_term_months || 24} Months`
                );
                setReason(latestAppraisal.model_difference_reason || "");
                setConditions(latestAppraisal.conditions || "");
            } else if (app) {
                setRecommendedAmount(
                    app.requested_amount != null ? String(app.requested_amount) : ""
                );
                setRecommendedTerm(`${app.requested_term_months || 24} Months`);
            }
        } catch (err) {
            const msg = err?.message || "Failed to load application appraisal data.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [id, toast]);

    useEffect(() => {
        fetchContext();
    }, [fetchContext]);

    const saveAppraisal = async (submitToCommittee) => {
        if (!evidence.trim()) {
            setFeedback({
                type: "error",
                text: "Please enter a Summary of Evidence before saving.",
            });
            return;
        }
        if (submitToCommittee && !acknowledged) {
            setFeedback({
                type: "error",
                text: "Please tick the acknowledgement box before submitting to the Credit Committee.",
            });
            return;
        }

        setSaving(true);
        setFeedback(null);
        try {
            const payload = {
                recommendation: labelToRecommendationCode(recommendation),
                recommended_amount: recommendedAmount ? Number(recommendedAmount) : null,
                recommended_term_months: parseTermMonths(recommendedTerm),
                evidence_summary: evidence.trim(),
                policy_notes: policyNotes.trim() || null,
                model_difference_reason: reason.trim() || null,
                conditions: conditions.trim() || null,
                submit_to_committee: submitToCommittee,
            };

            const res = await apiRequest(
                `/api/officer/applications/${encodeURIComponent(id)}/appraisals`,
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                }
            );

            window.dispatchEvent(new Event("utimo:officer-counts-updated"));

            if (submitToCommittee) {
                const versionLabel = res?.version ? ` as version ${res.version}` : "";
                setFeedback({
                    type: "success",
                    text: `Appraisal for ${id} submitted to the Credit Committee queue${versionLabel}.`,
                });
                toast.success("Submitted to committee", `Appraisal for ${id} submitted.`);
            } else {
                setFeedback({
                    type: "draft",
                    text: `Appraisal draft saved for ${id} (${recommendation}, KSh ${Number(
                        recommendedAmount || 0
                    ).toLocaleString()}).`,
                });
                toast.success("Draft saved", `Appraisal draft saved for ${id}.`);
            }
        } catch (err) {
            const msg = err?.message || "Could not save appraisal.";
            setFeedback({ type: "error", text: msg });
            toast.error("Save failed", msg);
        } finally {
            setSaving(false);
        }
    };

    const handleSaveDraft = () => saveAppraisal(false);

    const handleSubmit = (e) => {
        e.preventDefault();
        saveAppraisal(true);
    };

    const requestedAmountText = application?.requested_amount
        ? `KSh ${Number(application.requested_amount).toLocaleString()}`
        : "—";

    const pdText =
        latestRisk?.default_probability != null
            ? `${(Number(latestRisk.default_probability) * 100).toFixed(1)}% PD`
            : "Not Run";
    const capText =
        latestRisk?.recommended_amount != null
            ? ` · Cap ${Number(latestRisk.recommended_amount).toLocaleString()}`
            : "";

    const dataQuality = latestRisk?.data_quality || (latestRisk ? "Complete" : "Pending");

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
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load appraisal context"
                        message={error}
                        onRetry={fetchContext}
                    />
                )}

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
                                disabled={loading || saving}
                                onChange={(e) => setEvidence(e.target.value)}
                                placeholder="Summarize savings history, arrears status, verified documents, and guarantor checks..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Eligibility & Policy Check Notes
                            </label>
                            <textarea
                                rows={2}
                                value={policyNotes}
                                disabled={loading || saving}
                                onChange={(e) => setPolicyNotes(e.target.value)}
                                placeholder="Note savings multiplier eligibility, DSR ratio, or policy exceptions..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                    Recommended Action
                                </label>
                                <select
                                    value={recommendation}
                                    disabled={loading || saving}
                                    onChange={(e) => setRecommendation(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none disabled:opacity-60"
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
                                    disabled={loading || saving}
                                    onChange={(e) => setRecommendedAmount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none disabled:opacity-60"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                    Recommended Term
                                </label>
                                <select
                                    value={recommendedTerm}
                                    disabled={loading || saving}
                                    onChange={(e) => setRecommendedTerm(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none disabled:opacity-60"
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
                                disabled={loading || saving}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Explain why your recommendation matches or differs from the model estimate..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#0F294A] dark:text-white mb-1.5">
                                Conditions for Committee Consideration
                            </label>
                            <textarea
                                rows={2}
                                value={conditions}
                                disabled={loading || saving}
                                onChange={(e) => setConditions(e.target.value)}
                                placeholder="Any pre-disbursement conditions (e.g., pending guarantor consent or PSV insurance)..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 disabled:opacity-60"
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
                                        {loading ? "—" : requestedAmountText}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">Model Estimate</span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        {loading ? "—" : `${pdText}${capText}`}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">Data Quality</span>
                                    <span
                                        className={`font-semibold ${dataQuality === "Complete"
                                                ? "text-[#006D30] dark:text-green-400"
                                                : "text-[#9B4500] dark:text-amber-400"
                                            }`}
                                    >
                                        {loading ? "—" : dataQuality}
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
                                    and that the Credit Committee holds final decision authority.
                                </span>
                            </label>

                            <div className="space-y-2">
                                <button
                                    type="submit"
                                    disabled={loading || saving}
                                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-60"
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    {saving ? "Submitting..." : "Submit to Committee"}
                                </button>
                                <button
                                    type="button"
                                    disabled={loading || saving}
                                    onClick={handleSaveDraft}
                                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors disabled:opacity-60"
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