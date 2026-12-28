import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    ChevronDown,
    Clock,
    HelpCircle,
    Loader2,
    Mail,
    MapPin,
    MessageSquare,
    Phone,
    RefreshCw,
    Send,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const CATEGORY_OPTIONS = [
    { value: "MISSING_CONTRIBUTION", label: "Missing or Incorrect Contribution" },
    { value: "BALANCE_QUESTION", label: "Savings / Share Balance Question" },
    { value: "LOAN_APPLICATION", label: "Loan Application / Guarantor Help" },
    { value: "REPAYMENT", label: "Loan Repayment Query" },
    { value: "PROFILE_UPDATE", label: "Profile or Vehicle Update" },
    { value: "OTHER", label: "General Inquiry / Other" },
];

const FAQS = [
    {
        q: "When do my daily vehicle contributions appear in my balance?",
        a: "Contributions are posted by the SACCO office after M-Pesa or route check-off reconciliation, usually by end of business day. If an entry is missing after 24 hours, report it using the form above with your M-Pesa code.",
    },
    {
        q: "Why is there no Pay or Deposit button on the Member Portal?",
        a: "For security and audit accuracy, the Member Portal is read-only for financial records. All deposits and loan repayments are posted by authorized SACCO staff once confirmed through approved payment channels.",
    },
    {
        q: "How long does a loan application review take?",
        a: "Standard applications are reviewed within 3–5 working days once all required guarantor details and supporting records are submitted.",
    },
];

function formatDate(dateValue) {
    if (!dateValue) return "—";
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return String(dateValue);
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function formatLabel(value) {
    if (!value) return "—";
    return value
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getStatusBadge(status) {
    switch (status) {
        case "RESOLVED":
        case "CLOSED":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "IN_PROGRESS":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        case "WAITING_FOR_MEMBER":
        case "OPEN":
        default:
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
    }
}

export default function MemberHelpPage() {
    const toast = useToast();

    const [category, setCategory] = useState("MISSING_CONTRIBUTION");
    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState("");
    const [submittedNotice, setSubmittedNotice] = useState("");

    const [loadingRequests, setLoadingRequests] = useState(true);
    const [requestsError, setRequestsError] = useState("");
    const [requests, setRequests] = useState([]);
    const [expandedRequestId, setExpandedRequestId] = useState(null);
    const [replyDrafts, setReplyDrafts] = useState({});
    const [sendingReplyId, setSendingReplyId] = useState(null);

    const [openFaq, setOpenFaq] = useState(0);

    const fetchRequests = async () => {
        setLoadingRequests(true);
        setRequestsError("");
        try {
            const data = await apiRequest("/api/members/me/support-requests");
            const items = Array.isArray(data?.items) ? data.items : [];
            setRequests(items);
            if (items.length > 0) {
                setExpandedRequestId((prev) =>
                    items.some((r) => r.support_request_id === prev)
                        ? prev
                        : items[0].support_request_id
                );
            }
        } catch (err) {
            const msg = err?.message || "Failed to load your support requests.";
            setRequestsError(msg);
        } finally {
            setLoadingRequests(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        setSubmittedNotice("");

        if (subject.trim().length < 3) {
            setFormError("Please enter a short subject (at least 3 characters).");
            return;
        }
        if (message.trim().length < 5) {
            setFormError("Please describe your issue in a bit more detail.");
            return;
        }

        setSubmitting(true);
        try {
            const res = await apiRequest("/api/members/me/support-requests", {
                method: "POST",
                body: JSON.stringify({
                    category,
                    subject: subject.trim(),
                    message: message.trim(),
                }),
            });

            const noticeText = `Support request ${res.request_number} has been logged with the SACCO desk.`;
            setSubmittedNotice(noticeText);
            toast.success("Request sent", noticeText);
            setSubject("");
            setMessage("");
            await fetchRequests();
            if (res.support_request_id) {
                setExpandedRequestId(res.support_request_id);
            }
        } catch (err) {
            const msg = err?.message || "Could not submit your support request.";
            setFormError(msg);
            toast.error("Submission failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleSendReply = async (requestId) => {
        const text = (replyDrafts[requestId] || "").trim();
        if (!text) return;

        setSendingReplyId(requestId);
        try {
            await apiRequest(`/api/members/me/support-requests/${requestId}/messages`, {
                method: "POST",
                body: JSON.stringify({ message: text }),
            });
            setReplyDrafts((prev) => ({ ...prev, [requestId]: "" }));
            toast.success("Reply sent", "Your message was added to the request.");
            await fetchRequests();
        } catch (err) {
            toast.error("Could not send reply", err?.message || "Try again.");
        } finally {
            setSendingReplyId(null);
        }
    };

    return (
        <MemberLayout title="Help & Support">
            <div className="space-y-5 max-w-5xl">
                {/* Breadcrumb */}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    <Link
                        to="/member"
                        className="hover:text-[#1D5BB8] dark:hover:text-blue-400"
                    >
                        Home
                    </Link>{" "}
                    <span className="mx-1">›</span>
                    <span className="font-semibold text-[#0F294A] dark:text-white">
                        Help & Support
                    </span>
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left Column: Support Request Form & FAQs */}
                    <div className="lg:col-span-7 space-y-5">
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <div>
                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    Submit a Support Request
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Report a missing transaction, ask about a loan repayment, or request member assistance.
                                </p>
                            </div>

                            {formError && (
                                <AlertBanner
                                    type="error"
                                    title="Could not send request"
                                    message={formError}
                                    dismissible
                                    onDismiss={() => setFormError("")}
                                />
                            )}

                            {submittedNotice && (
                                <AlertBanner
                                    type="success"
                                    title="Support request logged"
                                    message={submittedNotice}
                                    dismissible
                                    onDismiss={() => setSubmittedNotice("")}
                                />
                            )}

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Category
                                    </label>
                                    <select
                                        value={category}
                                        onChange={(e) => setCategory(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    >
                                        {CATEGORY_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Subject <span className="text-[#BF0715]">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={180}
                                        value={subject}
                                        onChange={(e) => setSubject(e.target.value)}
                                        placeholder="e.g. Missing contribution for KDA 482B on 18 Dec"
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Message <span className="text-[#BF0715]">*</span>
                                    </label>
                                    <textarea
                                        required
                                        rows={4}
                                        value={message}
                                        onChange={(e) => setMessage(e.target.value)}
                                        placeholder="Include date, amount, vehicle plate, M-Pesa code, or question details..."
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <Send className="w-4 h-4" />
                                        )}
                                        {submitting ? "Sending…" : "Send Support Request"}
                                    </button>
                                </div>
                            </form>
                        </section>

                        {/* Quick FAQs */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <div className="flex items-center gap-2">
                                <HelpCircle className="w-4 h-4 text-[#1D5BB8] dark:text-blue-400" />
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Frequently Asked Questions
                                </h3>
                            </div>

                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {FAQS.map((item, idx) => {
                                    const isOpen = openFaq === idx;
                                    return (
                                        <div key={item.q} className="py-3">
                                            <button
                                                type="button"
                                                onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                                                className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#0F294A] dark:text-white"
                                            >
                                                <span>{item.q}</span>
                                                <ChevronDown
                                                    className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""
                                                        }`}
                                                />
                                            </button>
                                            {isOpen && (
                                                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                                    {item.a}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    </div>

                    {/* Right Column: Contact & My Support Requests */}
                    <div className="lg:col-span-5 space-y-5">
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3.5">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                SACCO Member Desk
                            </h3>

                            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300">
                                <div className="flex items-start gap-2.5">
                                    <Phone className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400 mt-0.5" />
                                    <div>
                                        <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums">
                                            +254 700 412 800
                                        </p>
                                        <p className="text-slate-500 dark:text-slate-400">
                                            Mon–Fri, 8am–5pm
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-2.5">
                                    <Mail className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400 mt-0.5" />
                                    <p className="font-medium text-[#0F294A] dark:text-white">
                                        support@utimosacco.co.ke
                                    </p>
                                </div>

                                <div className="flex items-start gap-2.5">
                                    <MapPin className="w-4 h-4 shrink-0 text-[#1D5BB8] dark:text-blue-400 mt-0.5" />
                                    <p>Utimo Plaza, Kikuyu Town & River Road Desk</p>
                                </div>
                            </div>
                        </section>

                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    My Support Requests
                                </h3>
                                <button
                                    type="button"
                                    onClick={fetchRequests}
                                    disabled={loadingRequests}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                >
                                    <RefreshCw
                                        className={`w-3 h-3 ${loadingRequests ? "animate-spin" : ""
                                            }`}
                                    />
                                    Refresh
                                </button>
                            </div>

                            {requestsError && (
                                <AlertBanner
                                    type="error"
                                    title="Could not load requests"
                                    message={requestsError}
                                />
                            )}

                            {loadingRequests ? (
                                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                    <Loader2 className="w-4 h-4 animate-spin text-[#1D5BB8]" />
                                    Loading requests…
                                </div>
                            ) : requests.length === 0 ? (
                                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    You haven't submitted any support requests yet.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {requests.map((req) => {
                                        const isExpanded =
                                            expandedRequestId === req.support_request_id;
                                        const messages = Array.isArray(req.messages)
                                            ? req.messages
                                            : [];
                                        return (
                                            <div
                                                key={req.support_request_id}
                                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 overflow-hidden"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedRequestId(
                                                            isExpanded
                                                                ? null
                                                                : req.support_request_id
                                                        )
                                                    }
                                                    className="w-full text-left p-3.5 space-y-1 hover:bg-slate-100/60 dark:hover:bg-slate-800/70 transition-colors"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[11px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
                                                            {req.request_number}
                                                        </span>
                                                        <span
                                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getStatusBadge(
                                                                req.status
                                                            )}`}
                                                        >
                                                            {formatLabel(req.status)}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                                        {req.subject}
                                                    </p>
                                                    <p className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Clock className="w-3 h-3 shrink-0" />
                                                            {formatDate(req.updated_at)}
                                                        </span>
                                                        <span className="inline-flex items-center gap-1">
                                                            <MessageSquare className="w-3 h-3" />
                                                            {messages.length}
                                                        </span>
                                                    </p>
                                                </button>

                                                {isExpanded && (
                                                    <div className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2.5">
                                                        <div className="max-h-48 overflow-y-auto space-y-2">
                                                            {messages.map((m) => (
                                                                <div
                                                                    key={m.support_request_message_id}
                                                                    className={`rounded-lg px-3 py-2 text-xs ${m.from_member
                                                                            ? "bg-[#E6F0FA] dark:bg-blue-950/50 text-[#0F294A] dark:text-blue-100 ml-4"
                                                                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 mr-4"
                                                                        }`}
                                                                >
                                                                    <p className="whitespace-pre-line">
                                                                        {m.message}
                                                                    </p>
                                                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                                                                        {m.from_member
                                                                            ? "You"
                                                                            : "SACCO Support"}{" "}
                                                                        · {formatDate(m.created_at)}
                                                                    </p>
                                                                </div>
                                                            ))}
                                                        </div>

                                                        {req.status !== "CLOSED" && (
                                                            <div className="flex gap-2 pt-1">
                                                                <input
                                                                    type="text"
                                                                    value={
                                                                        replyDrafts[
                                                                        req.support_request_id
                                                                        ] || ""
                                                                    }
                                                                    onChange={(e) =>
                                                                        setReplyDrafts((prev) => ({
                                                                            ...prev,
                                                                            [req.support_request_id]:
                                                                                e.target.value,
                                                                        }))
                                                                    }
                                                                    placeholder="Write a follow-up reply..."
                                                                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    disabled={
                                                                        sendingReplyId ===
                                                                        req.support_request_id
                                                                    }
                                                                    onClick={() =>
                                                                        handleSendReply(
                                                                            req.support_request_id
                                                                        )
                                                                    }
                                                                    className="rounded-lg bg-[#1D5BB8] hover:bg-[#004395] disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
                                                                >
                                                                    {sendingReplyId ===
                                                                        req.support_request_id
                                                                        ? "…"
                                                                        : "Reply"}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </div>
                </div>
            </div>
        </MemberLayout>
    );
}