import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    CheckCircle2,
    Circle,
    Clock,
    FileText,
    Info,
    Loader2,
    PlusCircle,
    RefreshCw,
    Users,
    XCircle,
} from "lucide-react";
import MemberLayout from "../../../components/MemberLayout";
import AlertBanner from "../../../components/alerts/AlertBanner";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

function formatKSh(value) {
    const num = Number(value) || 0;
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatDate(dateValue) {
    if (!dateValue) return "—";
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return String(dateValue);
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatStatusLabel(status) {
    if (!status) return "Unknown";
    return status
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getStatusBadge(status) {
    switch (status) {
        case "APPROVED":
        case "DISBURSED":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "REJECTED":
        case "CANCELLED":
        case "WITHDRAWN":
            return "bg-red-100 text-[#93000B] dark:bg-red-950/60 dark:text-red-300";
        case "PENDING_INFO":
        case "MORE_INFO_NEEDED":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "SUBMITTED":
        case "UNDER_REVIEW":
        case "COMMITTEE_REVIEW":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        default:
            return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    }
}

function buildProgressSteps(app) {
    const history = Array.isArray(app?.status_history) ? app.status_history : [];
    if (history.length > 0) {
        const steps = history.map((h, idx) => {
            const isLast = idx === history.length - 1;
            const terminal = [
                "APPROVED",
                "DISBURSED",
                "REJECTED",
                "CANCELLED",
                "WITHDRAWN",
            ].includes(h.to_status);
            return {
                label: `${formatStatusLabel(h.to_status)}${h.changed_at ? ` (${formatDate(h.changed_at)})` : ""
                    }`,
                reason: h.reason || null,
                state: terminal
                    ? h.to_status === "REJECTED" || h.to_status === "CANCELLED"
                        ? "rejected"
                        : "done"
                    : isLast
                        ? "active"
                        : "done",
            };
        });

        const currentTerminal = [
            "APPROVED",
            "DISBURSED",
            "REJECTED",
            "CANCELLED",
            "WITHDRAWN",
        ].includes(app.status);

        if (!currentTerminal) {
            steps.push({
                label: "Awaiting Committee Decision",
                reason: null,
                state: "pending",
            });
        }
        return steps;
    }

    const doneSubmitted = Boolean(app.submitted_at || app.created_at);
    return [
        {
            label: `Submitted (${formatDate(app.submitted_at || app.created_at)})`,
            reason: null,
            state: doneSubmitted ? "done" : "pending",
        },
        {
            label: `Current Status: ${formatStatusLabel(app.status)}`,
            reason: null,
            state: ["APPROVED", "DISBURSED"].includes(app.status)
                ? "done"
                : ["REJECTED", "CANCELLED", "WITHDRAWN"].includes(app.status)
                    ? "rejected"
                    : "active",
        },
    ];
}

export default function MemberApplicationsPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [applications, setApplications] = useState([]);
    const [selectedId, setSelectedId] = useState(null);

    const fetchApplications = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/loans/me/applications");
            const items = Array.isArray(data?.items) ? data.items : [];
            setApplications(items);
            if (items.length > 0) {
                setSelectedId((prev) =>
                    items.some((a) => a.loan_application_id === prev)
                        ? prev
                        : items[0].loan_application_id
                );
            } else {
                setSelectedId(null);
            }
        } catch (err) {
            const msg = err?.message || "Failed to load your loan applications.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchApplications();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const selected =
        applications.find((app) => app.loan_application_id === selectedId) ||
        applications[0] ||
        null;

    const steps = selected ? buildProgressSteps(selected) : [];

    return (
        <MemberLayout title="My Applications">
            <div className="space-y-5 max-w-5xl">
                {/* Breadcrumb & CTA */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            <Link
                                to="/member"
                                className="hover:text-[#1D5BB8] dark:hover:text-blue-400"
                            >
                                Home
                            </Link>{" "}
                            <span className="mx-1">›</span>
                            <span>My Loans</span>
                            <span className="mx-1">›</span>
                            <span className="font-semibold text-[#0F294A] dark:text-white">
                                My Applications
                            </span>
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            Track the progress of your submitted loan applications.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={fetchApplications}
                            disabled={loading}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                        <Link
                            to="/member/loans/apply"
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                        >
                            <PlusCircle className="w-4 h-4" />
                            New Application
                        </Link>
                    </div>
                </div>

                {error && (
                    <AlertBanner
                        type="error"
                        title="Could not load applications"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {loading ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1D5BB8]" />
                        <p className="text-sm">Loading your applications…</p>
                    </div>
                ) : applications.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                        <FileText className="w-8 h-8 mx-auto text-slate-400" />
                        <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                            No loan applications yet
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                            Once you submit a loan application, you can follow its status, guarantors, and official decision right here.
                        </p>
                        <Link
                            to="/member/loans/apply"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-sm font-semibold text-white transition-colors"
                        >
                            <PlusCircle className="w-4 h-4" />
                            Apply for a Loan
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Applications List */}
                        <div className="lg:col-span-5 space-y-3">
                            <h2 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                Submitted Applications ({applications.length})
                            </h2>

                            {applications.map((app) => {
                                const isSelected =
                                    app.loan_application_id === selected?.loan_application_id;
                                return (
                                    <button
                                        key={app.loan_application_id}
                                        type="button"
                                        onClick={() => setSelectedId(app.loan_application_id)}
                                        className={`w-full text-left rounded-xl border p-4 transition-all ${isSelected
                                                ? "border-[#1D5BB8] ring-2 ring-[#1D5BB8]/15 bg-white dark:bg-slate-900"
                                                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
                                            }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                                                {app.application_number}
                                            </span>
                                            <span
                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getStatusBadge(
                                                    app.status
                                                )}`}
                                            >
                                                {formatStatusLabel(app.status)}
                                            </span>
                                        </div>
                                        <p className="mt-1.5 text-sm font-semibold text-[#0F294A] dark:text-white tabular-nums">
                                            {app.product_name} · {formatKSh(app.requested_amount)}
                                        </p>
                                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                            Submitted {formatDate(app.submitted_at || app.created_at)} ·{" "}
                                            {app.requested_term_months} months
                                        </p>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Application Details */}
                        {selected && (
                            <div className="lg:col-span-7 space-y-4">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                                {selected.application_number} — {selected.product_name}
                                            </h2>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                                                Requested: {formatKSh(selected.requested_amount)} ·{" "}
                                                {selected.requested_term_months} months ·{" "}
                                                {selected.annual_interest_rate}% p.a. ·{" "}
                                                {formatStatusLabel(selected.repayment_frequency)}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                Purpose: {formatStatusLabel(selected.purpose_code)}
                                                {selected.purpose_details
                                                    ? ` — ${selected.purpose_details}`
                                                    : ""}
                                            </p>
                                        </div>
                                        <span
                                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${getStatusBadge(
                                                selected.status
                                            )}`}
                                        >
                                            {formatStatusLabel(selected.status)}
                                        </span>
                                    </div>

                                    {/* Status History Stepper */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                                            Application Progress
                                        </h3>
                                        <ol className="space-y-3">
                                            {steps.map((step, idx) => (
                                                <li
                                                    key={idx}
                                                    className="flex items-start gap-2.5 text-sm"
                                                >
                                                    {step.state === "done" && (
                                                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#006D30] dark:text-green-400" />
                                                    )}
                                                    {step.state === "rejected" && (
                                                        <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#BF0715] dark:text-red-400" />
                                                    )}
                                                    {step.state === "active" && (
                                                        <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#1D5BB8] dark:text-blue-400" />
                                                    )}
                                                    {step.state === "pending" && (
                                                        <Circle className="w-4 h-4 shrink-0 mt-0.5 text-slate-300 dark:text-slate-600" />
                                                    )}
                                                    <div>
                                                        <span
                                                            className={
                                                                step.state === "done"
                                                                    ? "font-medium text-[#006D30] dark:text-green-400"
                                                                    : step.state === "rejected"
                                                                        ? "font-medium text-[#BF0715] dark:text-red-400"
                                                                        : step.state === "active"
                                                                            ? "font-semibold text-[#1D5BB8] dark:text-blue-400"
                                                                            : "text-slate-500 dark:text-slate-400"
                                                            }
                                                        >
                                                            {step.label}
                                                        </span>
                                                        {step.reason && (
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                                {step.reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                </li>
                                            ))}
                                        </ol>
                                    </div>

                                    {/* Guarantors */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2.5">
                                            <Users className="w-3.5 h-3.5 text-[#1D5BB8]" />
                                            Guarantors ({selected.guarantors?.length || 0})
                                        </h3>
                                        {selected.guarantors && selected.guarantors.length > 0 ? (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                {selected.guarantors.map((g) => (
                                                    <div
                                                        key={g.id}
                                                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/40 px-3 py-2.5"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-semibold text-[#0F294A] dark:text-white truncate">
                                                                    {g.full_name}
                                                                </p>
                                                                <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                                                    {g.member_number}
                                                                    {g.guarantee_amount
                                                                        ? ` · ${formatKSh(
                                                                            g.guarantee_amount
                                                                        )}`
                                                                        : ""}
                                                                </p>
                                                            </div>
                                                            <span className="rounded-full bg-slate-200/80 dark:bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                                                {formatStatusLabel(g.status)}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                No guarantors listed for this application.
                                            </p>
                                        )}
                                    </div>

                                    {/* Official Member-Safe Decision */}
                                    {selected.decision ? (
                                        <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-3.5 space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F294A] dark:text-white">
                                                    <Info className="w-3.5 h-3.5 text-[#1D5BB8] dark:text-blue-400" />
                                                    Official Decision (
                                                    {formatDate(selected.decision.recorded_at)})
                                                </div>
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${getStatusBadge(
                                                        selected.decision.outcome
                                                    )}`}
                                                >
                                                    {formatStatusLabel(selected.decision.outcome)}
                                                </span>
                                            </div>
                                            {selected.decision.approved_amount != null && (
                                                <p className="text-xs text-[#0F294A] dark:text-slate-200 tabular-nums">
                                                    Approved:{" "}
                                                    <strong>
                                                        {formatKSh(selected.decision.approved_amount)}
                                                    </strong>{" "}
                                                    over{" "}
                                                    <strong>
                                                        {selected.decision.approved_term_months} months
                                                    </strong>
                                                </p>
                                            )}
                                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                                {selected.decision.member_explanation ||
                                                    "No additional member message recorded."}
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1D5BB8] dark:text-blue-400" />
                                            <p>
                                                Your application is awaiting review. When the SACCO records an official decision, the member-facing summary will appear here.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </MemberLayout>
    );
}