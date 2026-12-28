import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    CheckCircle2,
    ClipboardCheck,
    Download,
    FileText,
    XCircle,
} from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest, getToken } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function getDocId(doc) {
    return doc?.loan_application_document_id ?? doc?.document_id ?? doc?.id ?? null;
}

function getErrorMessage(err, fallback) {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (typeof err.message === "string") return err.message;
    if (Array.isArray(err.detail)) {
        return err.detail.map((d) => d?.msg || JSON.stringify(d)).join("; ");
    }
    if (typeof err.detail === "string") return err.detail;
    return fallback;
}

function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatAppStatus(status) {
    const map = {
        DRAFT: "Draft",
        SUBMITTED: "Submitted",
        PENDING_REVIEW: "Pending Review",
        UNDER_REVIEW: "Under Review",
        MORE_INFO_NEEDED: "More Info Needed",
        APPRAISAL_DRAFT: "Appraisal Draft",
        AWAITING_COMMITTEE: "Awaiting Committee",
        RETURNED_FOR_APPRAISAL: "Returned for Appraisal",
        APPROVED: "Approved",
        ADJUSTED: "Adjusted",
        DECLINED: "Declined",
        WITHDRAWN: "Withdrawn",
        CLOSED: "Closed",
    };
    return map[status] || status || "—";
}

function formatGuarantorStatus(status) {
    const val = String(status || "").toUpperCase();
    if (val === "ACCEPTED" || val === "VERIFIED") return "Accepted";
    if (val === "DECLINED") return "Declined";
    if (val === "RELEASED") return "Released";
    if (val === "INVITED") return "Invited";
    return "Pending";
}

function formatDocType(type) {
    const map = {
        MPESA_BANK_STATEMENT: "6-Month Bank & M-Pesa Statement",
        INCOME_VERIFICATION: "Income Verification",
        GUARANTOR_CONSENT: "Guarantor Consent Form",
        PSV_INSURANCE: "PSV Insurance Certificate",
        LOGBOOK_OR_PROFORMA: "Vehicle Logbook / Valuation Quote",
        OTHER: "Supporting Document",
    };
    return map[type] || type || "Supporting Document";
}

function formatDocStatus(status) {
    const val = String(status || "").toUpperCase();
    if (val === "VERIFIED") return "Verified";
    if (val === "REJECTED") return "Rejected";
    if (val === "REPLACED") return "Replaced";
    if (val === "MISSING") return "Missing";
    return "Pending Review";
}

function formatCheckStatus(result) {
    const val = String(result || "").toUpperCase();
    if (val === "PASS" || val === "PASSED" || val === "MET") return "Pass";
    if (val === "REVIEW" || val === "NEEDS_REVIEW" || val === "WARNING") return "Needs Review";
    if (val === "FAIL" || val === "FAILED" || val === "NOT_MET") return "Not Met";
    return result || "Needs Review";
}

function badgeClass(status) {
    switch (status) {
        case "Pass":
        case "Verified":
        case "Accepted":
        case "Assessment Complete":
        case "Awaiting Committee":
        case "Approved":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "Needs Review":
        case "More Info Needed":
        case "Returned for Appraisal":
        case "Stale":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Pending Review":
        case "Under Review":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        default:
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
    }
}

export default function OfficerApplicationDetailPage() {
    const { id = "" } = useParams();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [detail, setDetail] = useState(null);
    const [reviewingDocId, setReviewingDocId] = useState(null);

    const fetchDetail = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest(`/api/officer/applications/${encodeURIComponent(id)}`);
            setDetail(data || null);
        } catch (err) {
            const msg = getErrorMessage(err, "Failed to load application details.");
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [id, toast]);

    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    const handleReviewDoc = async (docId, verificationStatus) => {
        if (!docId) {
            toast.error("Review failed", "Missing document ID.");
            return;
        }
        setReviewingDocId(docId);
        try {
            await apiRequest(`/api/loans/documents/${docId}/review`, {
                method: "PATCH",
                body: JSON.stringify({ verification_status: verificationStatus }),
            });
            setDetail((prev) => {
                if (!prev) return prev;
                return {
                    ...prev,
                    documents: (prev.documents || []).map((d) =>
                        getDocId(d) === docId
                            ? { ...d, verification_status: verificationStatus }
                            : d
                    ),
                };
            });
            toast.success(
                verificationStatus === "VERIFIED" ? "Document verified" : "Document rejected",
                `Marked as ${verificationStatus.toLowerCase()}.`
            );
        } catch (err) {
            toast.error(
                "Review failed",
                getErrorMessage(err, "Could not update document status.")
            );
        } finally {
            setReviewingDocId(null);
        }
    };

    const handleDownloadDoc = async (doc) => {
        const docId = getDocId(doc);
        if (!docId) return;
        try {
            const token = getToken();
            const baseUrl = import.meta.env.VITE_API_BASE_URL || "";
            const res = await fetch(`${baseUrl}/api/loans/documents/${docId}/download`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });
            if (!res.ok) {
                throw new Error(`Download failed (${res.status})`);
            }
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = doc.original_filename || `document-${docId}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            toast.error("Download failed", getErrorMessage(err, "Could not download file."));
        }
    };

    const application = detail?.application || {};
    const member = detail?.member || {};
    const guarantors = Array.isArray(detail?.guarantors) ? detail.guarantors : [];
    const docs = Array.isArray(detail?.documents) ? detail.documents : [];
    const storedPolicyChecks = Array.isArray(detail?.eligibility_checks)
        ? detail.eligibility_checks
        : [];
    const risk = detail?.latest_risk_assessment || null;

    const savingsBalance = Number(member.normal_savings ?? member.savings_balance ?? 0);
    const shareCapital = Number(member.share_capital ?? 0);
    const joinedDate = member.joined_on || member.joined_at || member.created_at || null;

    const derivedPolicyChecks = useMemo(() => {
        if (storedPolicyChecks.length > 0) return storedPolicyChecks;
        if (loading || !detail) return [];

        const checks = [];

        // 1. Membership Tenure
        if (joinedDate) {
            const joined = new Date(joinedDate);
            const months = Number.isNaN(joined.getTime())
                ? 0
                : Math.max(0, Math.floor((Date.now() - joined.getTime()) / (1000 * 60 * 60 * 24 * 30.44)));
            checks.push({
                rule_code: "Membership Tenure (≥ 12 Months)",
                explanation: `Joined ${formatDate(joinedDate)} (${months} months)`,
                result: months >= 12 ? "PASS" : "NOT_MET",
            });
        }

        // 2. Savings Multiplier Limit
        const multiplier = Number(application.maximum_savings_multiplier ?? 3);
        const requested = Number(application.requested_amount ?? 0);
        const limit = savingsBalance * multiplier;
        checks.push({
            rule_code: `${multiplier}× Savings Multiplier Limit`,
            explanation: `Requested KSh ${requested.toLocaleString()} · Eligible up to KSh ${limit.toLocaleString()}`,
            result: requested <= limit && limit > 0 ? "PASS" : "NEEDS_REVIEW",
        });

        // 3. Required Guarantors
        const reqG = Number(application.required_guarantor_count ?? 0);
        const acceptedG = guarantors.filter((g) => {
            const s = String(g.status || g.consent_status || "").toUpperCase();
            return s === "ACCEPTED" || s === "VERIFIED";
        }).length;
        if (reqG > 0 || guarantors.length > 0) {
            checks.push({
                rule_code: `Guarantor Coverage (${reqG || guarantors.length} required)`,
                explanation: `${guarantors.length} listed · ${acceptedG} accepted/verified`,
                result:
                    acceptedG >= reqG && reqG > 0
                        ? "PASS"
                        : guarantors.length >= reqG
                            ? "NEEDS_REVIEW"
                            : "NOT_MET",
            });
        }

        // 4. Document Verification
        const activeDocs = docs.filter((d) => String(d.verification_status || "").toUpperCase() !== "REPLACED");
        const verifiedDocs = activeDocs.filter((d) => String(d.verification_status || "").toUpperCase() === "VERIFIED").length;
        const rejectedDocs = activeDocs.filter((d) => String(d.verification_status || "").toUpperCase() === "REJECTED").length;
        checks.push({
            rule_code: "Supporting Document Review",
            explanation: `${verifiedDocs} of ${activeDocs.length} verified${rejectedDocs > 0 ? ` · ${rejectedDocs} rejected` : ""}`,
            result:
                rejectedDocs > 0
                    ? "NOT_MET"
                    : activeDocs.length > 0 && verifiedDocs === activeDocs.length
                        ? "PASS"
                        : "NEEDS_REVIEW",
        });

        return checks;
    }, [storedPolicyChecks, loading, detail, joinedDate, application, savingsBalance, guarantors, docs]);

    const appRef = application.application_number || id;
    const statusLabel = formatAppStatus(application.status);
    const riskLabel = risk
        ? String(risk.assessment_status || "COMPLETE").toUpperCase() === "STALE"
            ? "Stale"
            : ["FAILED", "UNAVAILABLE"].includes(String(risk.assessment_status || "").toUpperCase())
                ? "Failed"
                : "Assessment Complete"
        : "Not Run";

    const memberName =
        member.full_name ||
        [member.first_name, member.last_name].filter(Boolean).join(" ") ||
        application.member_name ||
        "—";
    const memberNumber = member.member_number || application.member_number || "—";

    return (
        <OfficerLayout
            title={appRef}
            icon={ClipboardCheck}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Appraisal Queue", path: "/officer/queue" },
                { label: appRef, path: `/officer/applications/${appRef}` },
            ]}
            headerActions={
                <div className="flex flex-wrap gap-2">
                    <Link
                        to={`/officer/applications/${appRef}/request-info`}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                    >
                        Request More Info
                    </Link>
                    <Link
                        to={`/officer/applications/${appRef}/appraisal`}
                        className="rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                    >
                        Appraise & Recommend
                    </Link>
                </div>
            }
        >
            <div className="space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load application"
                        message={error}
                        onRetry={fetchDetail}
                    />
                )}

                {/* Application Summary Banner */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-[#0F294A] dark:text-white">
                                {loading ? "Loading application..." : `${memberName} (${memberNumber})`}
                            </h2>
                            {!loading && (
                                <>
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass(
                                            statusLabel
                                        )}`}
                                    >
                                        {statusLabel}
                                    </span>
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${riskLabel === "Not Run"
                                                ? "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300"
                                                : badgeClass(riskLabel)
                                            }`}
                                    >
                                        {riskLabel}
                                    </span>
                                </>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {member.route_name || member.branch_name || "Utimo SACCO"}
                            {application.vehicle_registration
                                ? ` · Vehicle ${application.vehicle_registration}`
                                : ""}
                            {application.submitted_at
                                ? ` · Submitted ${formatDate(application.submitted_at)}`
                                : ""}
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-6 text-left md:text-right">
                        <div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Requested Amount
                            </p>
                            <p className="text-lg font-bold tabular-nums text-[#0F294A] dark:text-white">
                                {loading
                                    ? "—"
                                    : `KSh ${Number(application.requested_amount || 0).toLocaleString()}`}
                            </p>
                        </div>
                        <div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Product & Term
                            </p>
                            <p className="text-sm font-bold text-[#0F294A] dark:text-white">
                                {loading
                                    ? "—"
                                    : `${application.product_name || "Loan"} · ${application.requested_term_months || "—"
                                    } Mo`}
                            </p>
                        </div>
                    </div>
                </section>

                <OfficerAppTabs appId={appRef} />

                {/* 2-Column Main Content */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left Column */}
                    <div className="lg:col-span-7 space-y-5">
                        {/* Application Overview */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                Application Overview
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Loan Purpose</p>
                                    <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                        {application.purpose_details ||
                                            application.purpose_description ||
                                            application.purpose_code ||
                                            "—"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-slate-500 dark:text-slate-400">Repayment Source</p>
                                    <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                        {application.repayment_source || "Daily Route Matatu Check-off"}
                                    </p>
                                </div>
                                {guarantors.length === 0 ? (
                                    <div className="sm:col-span-2">
                                        <p className="text-slate-500 dark:text-slate-400">Guarantors</p>
                                        <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                            No guarantors listed
                                        </p>
                                    </div>
                                ) : (
                                    guarantors.map((g, idx) => {
                                        const gStatus = formatGuarantorStatus(
                                            g.status || g.consent_status
                                        );
                                        const isAccepted = gStatus === "Accepted";
                                        return (
                                            <div key={g.id ?? g.member_id ?? idx}>
                                                <p className="text-slate-500 dark:text-slate-400">
                                                    Guarantor #{idx + 1}
                                                </p>
                                                <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                                    {g.full_name || g.guarantor_name || "Guarantor"}{" "}
                                                    {g.member_number ? `(${g.member_number})` : ""} ·{" "}
                                                    <span
                                                        className={
                                                            isAccepted
                                                                ? "text-[#006D30] dark:text-green-400"
                                                                : gStatus === "Declined"
                                                                    ? "text-[#BF0715] dark:text-red-400"
                                                                    : "text-[#9B4500] dark:text-amber-400"
                                                        }
                                                    >
                                                        {gStatus}
                                                    </span>
                                                </p>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </section>

                        {/* Member Financial History */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Member Financial History
                                </h3>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    As of {formatDate(application.updated_at || new Date().toISOString())}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Savings Balance
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh {savingsBalance.toLocaleString()}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Share Capital
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh {shareCapital.toLocaleString()}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Active Loan
                                    </p>
                                    <p className="mt-1 text-sm font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh {Number(member.active_loan_balance ?? 0).toLocaleString()}
                                    </p>
                                </div>
                                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Current Arrears
                                    </p>
                                    <p
                                        className={`mt-1 text-sm font-bold tabular-nums ${Number(member.arrears_amount ?? 0) > 0
                                                ? "text-[#BF0715] dark:text-red-400"
                                                : "text-[#006D30] dark:text-green-400"
                                            }`}
                                    >
                                        KSh {Number(member.arrears_amount ?? 0).toLocaleString()}
                                    </p>
                                </div>
                            </div>

                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                {member.summary_note ? (
                                    member.summary_note
                                ) : (
                                    <>
                                        Member joined on{" "}
                                        <strong className="text-[#0F294A] dark:text-white">
                                            {formatDate(joinedDate)}
                                        </strong>
                                        . Financial balances shown above reflect live posted SACCO ledger
                                        records.
                                    </>
                                )}
                            </p>
                        </section>
                    </div>

                    {/* Right Column */}
                    <div className="lg:col-span-5 space-y-5">
                        {/* Eligibility & Policy Checks */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                Eligibility & Policy Checks
                            </h3>
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                                        Loading policy checks...
                                    </p>
                                ) : derivedPolicyChecks.length === 0 ? (
                                    <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                                        No automated policy checks recorded yet for this application.
                                    </p>
                                ) : (
                                    derivedPolicyChecks.map((check, idx) => {
                                        const title =
                                            check.check_name ||
                                            check.rule_code ||
                                            check.title ||
                                            `Check ${idx + 1}`;
                                        const detailText =
                                            check.explanation ||
                                            check.details ||
                                            check.message ||
                                            check.detail ||
                                            "—";
                                        const statusText = formatCheckStatus(
                                            check.result || check.status
                                        );
                                        return (
                                            <div
                                                key={check.check_id || `${title}-${idx}`}
                                                className="py-2.5 flex items-start justify-between gap-2"
                                            >
                                                <div>
                                                    <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                                        {title}
                                                    </p>
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                        {detailText}
                                                    </p>
                                                </div>
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${badgeClass(
                                                        statusText
                                                    )}`}
                                                >
                                                    {statusText}
                                                </span>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </section>

                        {/* Supporting Documents */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                                <FileText className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Supporting Documents
                                </h3>
                            </div>

                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                                        Loading documents...
                                    </p>
                                ) : docs.length === 0 ? (
                                    <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                                        No supporting documents uploaded yet.
                                    </p>
                                ) : (
                                    docs.map((doc, idx) => {
                                        const docId = getDocId(doc);
                                        const label =
                                            doc.original_filename ||
                                            formatDocType(doc.document_type);
                                        const statusLabelDoc = formatDocStatus(
                                            doc.verification_status
                                        );
                                        const isPending = statusLabelDoc === "Pending Review";
                                        const busy = reviewingDocId === docId;

                                        return (
                                            <div
                                                key={docId ?? `${label}-${idx}`}
                                                className="py-2.5 flex items-center justify-between gap-2"
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-xs font-medium text-[#0F294A] dark:text-white truncate">
                                                        {label}
                                                    </p>
                                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                        {formatDocType(doc.document_type)}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDownloadDoc(doc)}
                                                        title="Download document"
                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#1D5BB8] dark:hover:text-blue-400"
                                                    >
                                                        <Download className="h-3.5 w-3.5" />
                                                    </button>
                                                    {isPending && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={busy}
                                                                onClick={() =>
                                                                    handleReviewDoc(docId, "VERIFIED")
                                                                }
                                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline disabled:opacity-50"
                                                            >
                                                                <CheckCircle2 className="h-3 w-3" />
                                                                Verify
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={busy}
                                                                onClick={() =>
                                                                    handleReviewDoc(docId, "REJECTED")
                                                                }
                                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BF0715] dark:text-red-400 hover:underline disabled:opacity-50"
                                                            >
                                                                <XCircle className="h-3 w-3" />
                                                                Reject
                                                            </button>
                                                        </>
                                                    )}
                                                    <span
                                                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${badgeClass(
                                                            statusLabelDoc
                                                        )}`}
                                                    >
                                                        {statusLabelDoc}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </OfficerLayout>
    );
}