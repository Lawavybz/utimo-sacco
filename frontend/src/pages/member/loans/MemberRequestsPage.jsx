import { useEffect, useState } from "react";
import {
    CheckCircle2,
    Clock,
    FileText,
    Inbox,
    Loader2,
    MessageSquareReply,
    RefreshCw,
    Send,
    Upload,
    UserCheck,
    XCircle,
} from "lucide-react";
import MemberLayout from "../../../components/MemberLayout";
import AlertBanner from "../../../components/alerts/AlertBanner";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const DOC_TYPES = [
    { value: "MPESA_BANK_STATEMENT", label: "M-Pesa / Bank Statement" },
    { value: "INCOME_VERIFICATION", label: "Income Verification" },
    { value: "GUARANTOR_CONSENT", label: "Guarantor Signed Consent Form" },
    { value: "PSV_INSURANCE", label: "PSV Insurance Certificate" },
    { value: "LOGBOOK_OR_PROFORMA", label: "Vehicle Logbook / Valuation Quote" },
    { value: "OTHER", label: "Other Supporting Document" },
];

function formatKSh(value) {
    const num = Number(value) || 0;
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatDateTime(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Nairobi",
    });
}

function getBadgeStyle(status) {
    switch (String(status || "").toUpperCase()) {
        case "ACCEPTED":
        case "RESPONDED":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "DECLINED":
        case "CANCELLED":
        case "EXPIRED":
            return "bg-red-100 text-[#93000B] dark:bg-red-950/60 dark:text-red-300";
        case "OPEN":
        case "PENDING":
        case "INVITED":
        default:
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
    }
}

function formatStatusLabel(status) {
    if (!status) return "Pending";
    return String(status)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function MemberRequestsPage() {
    const toast = useToast();
    const [activeTab, setActiveTab] = useState("info");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [infoRequests, setInfoRequests] = useState([]);
    const [openInfoCount, setOpenInfoCount] = useState(0);

    const [guarantorRequests, setGuarantorRequests] = useState([]);
    const [pendingGuarantorCount, setPendingGuarantorCount] = useState(0);

    // Inline form states keyed by loan_information_request_id
    const [replyMessages, setReplyMessages] = useState({});
    const [replyDocTypes, setReplyDocTypes] = useState({});
    const [replyFiles, setReplyFiles] = useState({});
    const [submittingInfoId, setSubmittingInfoId] = useState(null);
    const [submittingGuarantorId, setSubmittingGuarantorId] = useState(null);

    const notifyBadgeRefresh = () => {
        window.dispatchEvent(new Event("utimo:member-counts-updated"));
    };

    const loadRequests = async (autoSelectTab = false) => {
        setLoading(true);
        setError("");
        try {
            const [infoRes, guarRes] = await Promise.all([
                apiRequest("/api/loans/me/info-requests"),
                apiRequest("/api/loans/me/guarantor-requests"),
            ]);

            const infoItems = Array.isArray(infoRes?.items) ? infoRes.items : [];
            const guarItems = Array.isArray(guarRes?.items) ? guarRes.items : [];
            const openInfo = Number(infoRes?.open_count ?? 0);
            const pendGuar = Number(guarRes?.pending_count ?? 0);

            setInfoRequests(infoItems);
            setOpenInfoCount(openInfo);
            setGuarantorRequests(guarItems);
            setPendingGuarantorCount(pendGuar);

            if (autoSelectTab && openInfo === 0 && pendGuar > 0) {
                setActiveTab("guarantor");
            }
        } catch (err) {
            const msg = err?.message || "Could not load your requests.";
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadRequests(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleGuarantorDecision = async (guarantorId, decision) => {
        setSubmittingGuarantorId(guarantorId);
        try {
            const res = await apiRequest(
                `/api/loans/me/guarantor-requests/${guarantorId}/respond`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ decision }),
                }
            );
            toast.success(
                decision === "ACCEPTED" ? "Request Accepted" : "Request Declined",
                res?.message || "Your guarantor response has been recorded."
            );
            await loadRequests(false);
            notifyBadgeRefresh();
        } catch (err) {
            toast.error(
                "Action Failed",
                err?.message || "Could not update your guarantor response."
            );
        } finally {
            setSubmittingGuarantorId(null);
        }
    };

    const handleInfoResponseSubmit = async (e, requestId) => {
        e.preventDefault();
        const message = (replyMessages[requestId] || "").trim();
        const file = replyFiles[requestId] || null;
        const docType = replyDocTypes[requestId] || "OTHER";

        if (!message && !file) {
            toast.error(
                "Response Required",
                "Enter a message or attach a supporting document before sending."
            );
            return;
        }

        setSubmittingInfoId(requestId);
        try {
            const formData = new FormData();
            formData.append("response_message", message);
            formData.append("document_type", docType);
            if (file) formData.append("file", file);

            const res = await apiRequest(
                `/api/loans/me/info-requests/${requestId}/respond`,
                {
                    method: "POST",
                    body: formData,
                }
            );

            toast.success(
                "Response Sent",
                res?.message || "Your response was sent to the Credit Officer."
            );
            setReplyMessages((prev) => ({ ...prev, [requestId]: "" }));
            setReplyFiles((prev) => ({ ...prev, [requestId]: null }));
            await loadRequests(false);
            notifyBadgeRefresh();
        } catch (err) {
            toast.error(
                "Send Failed",
                err?.message || "Could not send your response."
            );
        } finally {
            setSubmittingInfoId(null);
        }
    };

    return (
        <MemberLayout
            title="Requests"
            icon={Inbox}
            breadcrumbs={[
                { label: "Home", path: "/member" },
                { label: "My Loans", path: "/member/loans/applications" },
                { label: "Requests" },
            ]}
            subtitle="Respond to Credit Officer information requests and fellow members' guarantor invitations."
            headerActions={
                <button
                    type="button"
                    onClick={() => loadRequests(false)}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#132945] px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#183152] transition disabled:opacity-60"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
        >
            <div className="space-y-5 max-w-5xl">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load requests"
                        message={error}
                    />
                )}

                {/* Summary cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                        type="button"
                        onClick={() => setActiveTab("info")}
                        className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${activeTab === "info"
                                ? "border-[#1D5BB8] bg-white dark:bg-[#132945] shadow-sm ring-1 ring-[#1D5BB8]/20"
                                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#132945]/70 hover:border-slate-300 dark:hover:border-slate-700"
                            }`}
                    >
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EBF1FF] text-[#1D5BB8] dark:bg-[#1D5BB8]/20 dark:text-sky-300">
                                <MessageSquareReply className="h-5 w-5" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Officer Info Requests
                                </p>
                                <p className="text-lg font-bold text-[#0F294A] dark:text-white tabular-nums">
                                    {loading ? "—" : `${openInfoCount} Open`}
                                </p>
                            </div>
                        </div>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            {infoRequests.length} total
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab("guarantor")}
                        className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${activeTab === "guarantor"
                                ? "border-[#1D5BB8] bg-white dark:bg-[#132945] shadow-sm ring-1 ring-[#1D5BB8]/20"
                                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#132945]/70 hover:border-slate-300 dark:hover:border-slate-700"
                            }`}
                    >
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300">
                                <UserCheck className="h-5 w-5" />
                            </div>
                            <div>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    Guarantor Requests
                                </p>
                                <p className="text-lg font-bold text-[#0F294A] dark:text-white tabular-nums">
                                    {loading ? "—" : `${pendingGuarantorCount} Pending`}
                                </p>
                            </div>
                        </div>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            {guarantorRequests.length} total
                        </span>
                    </button>
                </div>

                {/* Loading state */}
                {loading ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#132945] p-12 text-sm text-slate-500 dark:text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1D5BB8]" />
                        Loading your requests…
                    </div>
                ) : activeTab === "info" ? (
                    /* ---------- Officer Info Requests Tab ---------- */
                    infoRequests.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#132945] p-10 text-center">
                            <MessageSquareReply className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                            <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                No information requests
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                When a Credit Officer requests extra details or documents for one of your loan applications, it will appear here.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {infoRequests.map((req) => {
                                const isOpen = req.status === "OPEN";
                                const isSending =
                                    submittingInfoId === req.loan_information_request_id;
                                const selectedFile =
                                    replyFiles[req.loan_information_request_id] || null;

                                return (
                                    <div
                                        key={req.loan_information_request_id}
                                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#132945] p-5 space-y-4 shadow-sm"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-bold text-[#0F294A] dark:text-white tabular-nums">
                                                        {req.application_number}
                                                    </span>
                                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                                        • {req.product_name}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                    Requested by{" "}
                                                    <span className="font-medium text-slate-700 dark:text-slate-200">
                                                        {req.officer_name || "Credit Officer"}
                                                    </span>{" "}
                                                    · {formatDateTime(req.created_at)}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {req.due_at && isOpen && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                                        <Clock className="h-3 w-3" />
                                                        Due {formatDateTime(req.due_at)}
                                                    </span>
                                                )}
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeStyle(
                                                        req.status
                                                    )}`}
                                                >
                                                    {formatStatusLabel(req.status)}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Officer message */}
                                        <div className="rounded-lg border border-blue-100 dark:border-blue-900/50 bg-[#EBF1FF]/60 dark:bg-blue-950/30 p-3.5 text-sm text-[#0F294A] dark:text-slate-100 leading-relaxed">
                                            {req.request_message}
                                        </div>

                                        {/* Existing responses */}
                                        {Array.isArray(req.responses) &&
                                            req.responses.length > 0 && (
                                                <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                                        Your Response
                                                    </p>
                                                    {req.responses.map((resp) => (
                                                        <div
                                                            key={resp.loan_information_response_id}
                                                            className="rounded-lg bg-slate-50 dark:bg-[#0F294A]/60 p-3 text-xs text-slate-700 dark:text-slate-200 space-y-2"
                                                        >
                                                            {resp.response_message && (
                                                                <p>{resp.response_message}</p>
                                                            )}
                                                            {Array.isArray(resp.documents) &&
                                                                resp.documents.length > 0 && (
                                                                    <div className="flex flex-wrap gap-2">
                                                                        {resp.documents.map((doc) => (
                                                                            <span
                                                                                key={
                                                                                    doc.loan_information_response_document_id
                                                                                }
                                                                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#132945] px-2.5 py-1 text-[11px] font-medium"
                                                                            >
                                                                                <FileText className="h-3.5 w-3.5 text-[#1D5BB8]" />
                                                                                {doc.original_filename}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            <p className="text-[10px] text-slate-400">
                                                                Sent {formatDateTime(resp.created_at)}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                        {/* Reply form when OPEN */}
                                        {isOpen && (
                                            <form
                                                onSubmit={(e) =>
                                                    handleInfoResponseSubmit(
                                                        e,
                                                        req.loan_information_request_id
                                                    )
                                                }
                                                className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4"
                                            >
                                                <div>
                                                    <label className="block text-xs font-semibold text-[#0F294A] dark:text-slate-200 mb-1">
                                                        Your Message
                                                    </label>
                                                    <textarea
                                                        rows={3}
                                                        value={
                                                            replyMessages[
                                                            req.loan_information_request_id
                                                            ] || ""
                                                        }
                                                        onChange={(e) =>
                                                            setReplyMessages((prev) => ({
                                                                ...prev,
                                                                [req.loan_information_request_id]:
                                                                    e.target.value,
                                                            }))
                                                        }
                                                        placeholder="Provide the clarification or notes requested by the Credit Officer…"
                                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B192C] px-3 py-2 text-sm text-[#0F294A] dark:text-slate-100 placeholder:text-slate-400 focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                                    />
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                    <div>
                                                        <label className="block text-xs font-semibold text-[#0F294A] dark:text-slate-200 mb-1">
                                                            Document Type (Optional)
                                                        </label>
                                                        <select
                                                            value={
                                                                replyDocTypes[
                                                                req.loan_information_request_id
                                                                ] || "OTHER"
                                                            }
                                                            onChange={(e) =>
                                                                setReplyDocTypes((prev) => ({
                                                                    ...prev,
                                                                    [req.loan_information_request_id]:
                                                                        e.target.value,
                                                                }))
                                                            }
                                                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B192C] px-3 py-2 text-xs text-[#0F294A] dark:text-slate-100 focus:border-[#1D5BB8] focus:outline-none"
                                                        >
                                                            {DOC_TYPES.map((d) => (
                                                                <option key={d.value} value={d.value}>
                                                                    {d.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="block text-xs font-semibold text-[#0F294A] dark:text-slate-200 mb-1">
                                                            Attach File (PDF/JPG/PNG, max 5 MB)
                                                        </label>
                                                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B192C] px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:border-[#1D5BB8] transition">
                                                            <Upload className="h-3.5 w-3.5 shrink-0 text-[#1D5BB8]" />
                                                            <span className="truncate">
                                                                {selectedFile
                                                                    ? selectedFile.name
                                                                    : "Choose file…"}
                                                            </span>
                                                            <input
                                                                type="file"
                                                                accept=".pdf,.jpg,.jpeg,.png"
                                                                className="sr-only"
                                                                onChange={(e) =>
                                                                    setReplyFiles((prev) => ({
                                                                        ...prev,
                                                                        [req.loan_information_request_id]:
                                                                            e.target.files?.[0] ||
                                                                            null,
                                                                    }))
                                                                }
                                                            />
                                                        </label>
                                                    </div>
                                                </div>

                                                <div className="flex justify-end">
                                                    <button
                                                        type="submit"
                                                        disabled={isSending}
                                                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#174a96] transition disabled:opacity-60"
                                                    >
                                                        {isSending ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Send className="h-3.5 w-3.5" />
                                                        )}
                                                        {isSending
                                                            ? "Sending…"
                                                            : "Send Response"}
                                                    </button>
                                                </div>
                                            </form>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )
                ) : guarantorRequests.length === 0 ? (
                    /* ---------- Guarantor Requests Tab ---------- */
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#132945] p-10 text-center">
                        <UserCheck className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                        <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                            No guarantor requests
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            When another member nominates you as a guarantor on a loan application, you can accept or decline here.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {guarantorRequests.map((g) => {
                            const isPending =
                                g.status === "PENDING" || g.status === "INVITED";
                            const isBusy =
                                submittingGuarantorId ===
                                g.loan_application_guarantor_id;

                            return (
                                <div
                                    key={g.loan_application_guarantor_id}
                                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#132945] p-5 shadow-sm"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-bold text-[#0F294A] dark:text-white tabular-nums">
                                                    {g.application_number}
                                                </span>
                                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                                    • {g.product_name} · {g.requested_term_months} Mo
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                                                Applicant:{" "}
                                                <span className="font-semibold text-[#0F294A] dark:text-white">
                                                    {g.applicant_name}
                                                </span>{" "}
                                                ({g.applicant_member_number})
                                            </p>
                                        </div>
                                        <span
                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeStyle(
                                                g.status
                                            )}`}
                                        >
                                            {formatStatusLabel(g.status)}
                                        </span>
                                    </div>

                                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-lg bg-slate-50 dark:bg-[#0F294A]/60 p-3.5 text-xs">
                                        <div>
                                            <p className="text-slate-500 dark:text-slate-400">
                                                Loan Amount
                                            </p>
                                            <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums mt-0.5">
                                                {formatKSh(g.requested_amount)}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-slate-500 dark:text-slate-400">
                                                Guarantee Amount
                                            </p>
                                            <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums mt-0.5">
                                                {g.guarantee_amount != null
                                                    ? formatKSh(g.guarantee_amount)
                                                    : "Equal / Unspecified"}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-slate-500 dark:text-slate-400">
                                                {isPending ? "Requested On" : "Responded On"}
                                            </p>
                                            <p className="font-medium text-slate-700 dark:text-slate-200 mt-0.5">
                                                {formatDateTime(
                                                    isPending ? g.recorded_at : g.response_at
                                                )}
                                            </p>
                                        </div>
                                    </div>

                                    {isPending && (
                                        <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                    handleGuarantorDecision(
                                                        g.loan_application_guarantor_id,
                                                        "DECLINED"
                                                    )
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-transparent px-4 py-2 text-xs font-semibold text-[#93000B] dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition disabled:opacity-60"
                                            >
                                                <XCircle className="h-3.5 w-3.5" />
                                                Decline
                                            </button>
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() =>
                                                    handleGuarantorDecision(
                                                        g.loan_application_guarantor_id,
                                                        "ACCEPTED"
                                                    )
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#174a96] transition disabled:opacity-60"
                                            >
                                                {isBusy ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                )}
                                                Accept to Guarantee
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </MemberLayout>
    );
}