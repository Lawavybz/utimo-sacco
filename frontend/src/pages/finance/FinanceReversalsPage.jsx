import { useEffect, useState, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Search,
    Loader2,
    X,
    CheckCircle2,
    XCircle,
    Eye,
    FilePlus2,
    ClipboardCheck,
    RotateCcw,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import FieldError from "../../components/alerts/FieldError";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

const CORRECTION_TYPES = [
    { value: "FULL_REVERSAL", label: "Full Reversal" },
    { value: "PARTIAL_ADJUSTMENT", label: "Partial Adjustment" },
    { value: "REALLOCATION", label: "Account Reallocation" },
];

const REGISTER_STATUS_OPTIONS = [
    { value: "All", label: "All Statuses" },
    { value: "PENDING", label: "Pending Approval" },
    { value: "POSTED", label: "Approved & Posted" },
    { value: "REJECTED", label: "Rejected" },
    { value: "REVERSED", label: "Reversed" },
];

const REGISTER_TYPE_OPTIONS = [
    { value: "All", label: "All Types" },
    { value: "Full Reversal", label: "Full Reversal" },
    { value: "Adjustment", label: "Adjustment" },
];

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

function formatApiError(err, fallback = "Something went wrong. Please try again.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    const detail = err?.data?.detail ?? err?.detail ?? err?.message;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) {
        const msgs = detail
            .map((d) => {
                if (typeof d === "string") return d;
                const field = Array.isArray(d?.loc) ? d.loc.slice(-1)[0] : "";
                return field ? `${field}: ${d.msg}` : d?.msg;
            })
            .filter(Boolean);
        if (msgs.length) return msgs.join(" · ");
    }
    return fallback;
}

function formatKsh(value) {
    const num = Number(value || 0);
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

function StatusBadge({ status }) {
    const normalized = String(status || "").toUpperCase();
    const styles = {
        POSTED: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
        PENDING: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
        REJECTED: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
        REVERSED: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    };
    const labels = {
        POSTED: "Approved & Posted",
        PENDING: "Pending Approval",
        REJECTED: "Rejected",
        REVERSED: "Reversed",
    };
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${styles[normalized] ||
                "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
        >
            {labels[normalized] || status || "Unknown"}
        </span>
    );
}

export default function FinanceReversalsPage() {
    const toast = useToast();
    const [searchParams] = useSearchParams();

    // Tab navigation: "request" | "register"
    const [activeTab, setActiveTab] = useState("request");

    // Lookup state
    const [lookupRef, setLookupRef] = useState("");
    const [lookupLoading, setLookupLoading] = useState(false);
    const [lookupError, setLookupError] = useState("");
    const [loadedTx, setLoadedTx] = useState(null);

    // Correction form state
    const [corrType, setCorrType] = useState("FULL_REVERSAL");
    const [adjAmount, setAdjAmount] = useState("");
    const [reason, setReason] = useState("");
    const [supportRef, setSupportRef] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [submitError, setSubmitError] = useState("");
    const [submitSuccess, setSubmitSuccess] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Register table state
    const [register, setRegister] = useState([]);
    const [registerLoading, setRegisterLoading] = useState(true);
    const [registerError, setRegisterError] = useState("");

    // Register filters & pagination
    const [regSearch, setRegSearch] = useState("");
    const [regStatus, setRegStatus] = useState("All");
    const [regType, setRegType] = useState("All");
    const [regDateFrom, setRegDateFrom] = useState("");
    const [regDateTo, setRegDateTo] = useState("");
    const [pageSize, setPageSize] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);

    // Review / Decide modal state
    const [selectedRow, setSelectedRow] = useState(null);
    const [decisionReason, setDecisionReason] = useState("");
    const [decisionError, setDecisionError] = useState("");
    const [deciding, setDeciding] = useState(false);

    const notifyCountsUpdated = () => {
        window.dispatchEvent(new Event("utimo:finance-counts-updated"));
    };

    const loadRegister = useCallback(async () => {
        setRegisterLoading(true);
        setRegisterError("");
        try {
            const res = await apiRequest("/api/finance/reversals");
            setRegister(Array.isArray(res?.items) ? res.items : []);
        } catch (err) {
            setRegisterError(formatApiError(err, "Failed to load reversals register."));
        } finally {
            setRegisterLoading(false);
        }
    }, []);

    const handleLookup = useCallback(
        async (overrideRef) => {
            const ref = String(overrideRef ?? lookupRef).trim();
            setLookupError("");
            setSubmitError("");
            setSubmitSuccess("");
            setFieldErrors({});

            if (!ref) {
                setLookupError(
                    "Enter a transaction reference, M-Pesa receipt, or transaction ID."
                );
                return;
            }

            setLookupLoading(true);
            try {
                const tx = await apiRequest(
                    `/api/finance/transactions/${encodeURIComponent(ref)}`
                );
                setLoadedTx(tx);
                setLookupRef(tx.transaction_number || ref);
                setCorrType("FULL_REVERSAL");
                setAdjAmount(String(tx.amount ?? ""));
            } catch (err) {
                setLoadedTx(null);
                setAdjAmount("");
                setLookupError(formatApiError(err, "Transaction not found."));
            } finally {
                setLookupLoading(false);
            }
        },
        [lookupRef]
    );

    useEffect(() => {
        loadRegister();
    }, [loadRegister]);

    // Support direct navigation like /finance/transactions/reversals?ref=SAV-2026-0004 or ?tab=register
    useEffect(() => {
        const refParam = searchParams.get("ref");
        const tabParam = searchParams.get("tab");
        if (tabParam === "register" || tabParam === "approvals") {
            setActiveTab("register");
        }
        if (refParam) {
            setActiveTab("request");
            setLookupRef(refParam);
            handleLookup(refParam);
        }
    }, [searchParams, handleLookup]);

    // Reset to page 1 when register filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [regSearch, regStatus, regType, regDateFrom, regDateTo, pageSize]);

    const pendingCount = useMemo(
        () => register.filter((r) => String(r.status || "").toUpperCase() === "PENDING").length,
        [register]
    );

    const filteredRegister = useMemo(() => {
        const q = regSearch.trim().toLowerCase();
        return register.filter((row) => {
            if (regStatus !== "All" && String(row.status || "").toUpperCase() !== regStatus) {
                return false;
            }
            if (regType !== "All" && row.type !== regType) {
                return false;
            }
            if (regDateFrom || regDateTo) {
                const rowDate = String(row.created_at || "").slice(0, 10);
                if (regDateFrom && (!rowDate || rowDate < regDateFrom)) return false;
                if (regDateTo && (!rowDate || rowDate > regDateTo)) return false;
            }
            if (q) {
                const haystack = [
                    row.corr_ref,
                    row.orig_ref,
                    row.member,
                    row.type,
                    row.requested_by,
                    row.description,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [register, regSearch, regStatus, regType, regDateFrom, regDateTo]);

    const totalPages = Math.max(1, Math.ceil(filteredRegister.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedRegister = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return filteredRegister.slice(start, start + pageSize);
    }, [filteredRegister, safePage, pageSize]);

    const hasActiveFilters =
        Boolean(regSearch.trim()) ||
        regStatus !== "All" ||
        regType !== "All" ||
        Boolean(regDateFrom) ||
        Boolean(regDateTo);

    const handleResetFilters = () => {
        setRegSearch("");
        setRegStatus("All");
        setRegType("All");
        setRegDateFrom("");
        setRegDateTo("");
        setCurrentPage(1);
    };

    const handleCorrectionTypeChange = (nextType) => {
        setCorrType(nextType);
        setFieldErrors((prev) => ({ ...prev, amount: undefined }));
        if (nextType === "FULL_REVERSAL" && loadedTx) {
            setAdjAmount(String(loadedTx.amount ?? ""));
        }
    };

    const handleResetForm = () => {
        setCorrType("FULL_REVERSAL");
        setAdjAmount(loadedTx ? String(loadedTx.amount ?? "") : "");
        setReason("");
        setSupportRef("");
        setFieldErrors({});
        setSubmitError("");
        setSubmitSuccess("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");
        setSubmitSuccess("");

        const errors = {};
        if (!loadedTx) {
            setSubmitError("Load an original posted transaction in Step 1 first.");
            return;
        }
        if (loadedTx.status !== "POSTED") {
            setSubmitError("Only POSTED transactions can be reversed or adjusted.");
            return;
        }

        const numericAmt = Number(adjAmount);
        if (!adjAmount || Number.isNaN(numericAmt) || numericAmt <= 0) {
            errors.amount = "Enter a valid adjustment amount greater than 0.";
        } else if (numericAmt > Number(loadedTx.amount)) {
            errors.amount = `Amount cannot exceed original posted amount (${formatKsh(loadedTx.amount)}).`;
        }

        const trimmedReason = reason.trim();
        if (trimmedReason.length < 10) {
            errors.reason = "Provide an audit justification of at least 10 characters.";
        } else if (trimmedReason.length > 400) {
            errors.reason = "Reason must not exceed 400 characters.";
        }

        if (supportRef.trim().length > 120) {
            errors.supporting_reference = "Supporting reference must not exceed 120 characters.";
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        setFieldErrors({});
        setSubmitting(true);
        try {
            const res = await apiRequest("/api/finance/reversals", {
                method: "POST",
                body: JSON.stringify({
                    original_ref: loadedTx.transaction_number,
                    correction_type: corrType,
                    amount: numericAmt,
                    reason: trimmedReason,
                    supporting_reference: supportRef.trim() || null,
                }),
            });

            const msg = `${res.corr_ref} created for ${res.orig_ref} (${formatKsh(res.amount)}) and queued for supervisor approval.`;
            setSubmitSuccess(msg);
            toast.success(
                "Reversal Request Submitted",
                `${res.corr_ref} is pending supervisor approval.`
            );

            setReason("");
            setSupportRef("");
            await Promise.all([loadRegister(), handleLookup(loadedTx.transaction_number)]);
            notifyCountsUpdated();
        } catch (err) {
            const msg = formatApiError(err, "Failed to submit reversal request.");
            setSubmitError(msg);
            toast.error("Submission Failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const openReviewModal = (row) => {
        setSelectedRow(row);
        setDecisionReason("");
        setDecisionError("");
    };

    const closeReviewModal = () => {
        if (deciding) return;
        setSelectedRow(null);
        setDecisionReason("");
        setDecisionError("");
    };

    const handleDecision = async (decision) => {
        if (!selectedRow) return;
        setDecisionError("");

        const trimmed = decisionReason.trim();
        if (trimmed.length < 5) {
            setDecisionError("Enter a review reason of at least 5 characters.");
            return;
        }

        setDeciding(true);
        try {
            const res = await apiRequest(
                `/api/finance/reversals/${encodeURIComponent(selectedRow.corr_ref)}/decide`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        decision,
                        reason: trimmed,
                    }),
                }
            );

            toast.success(
                decision === "APPROVED"
                    ? "Correction Approved & Posted"
                    : "Correction Rejected",
                `${res.corr_ref} has been ${decision.toLowerCase()}.`
            );
            closeReviewModal();
            await loadRegister();
            if (loadedTx && loadedTx.transaction_number === selectedRow.orig_ref) {
                await handleLookup(loadedTx.transaction_number);
            }
            notifyCountsUpdated();
        } catch (err) {
            const msg = formatApiError(err, "Could not finalize reversal decision.");
            setDecisionError(msg);
            toast.error("Decision Failed", msg);
        } finally {
            setDeciding(false);
        }
    };

    const numericAdj = Math.max(0, Number(adjAmount || 0));
    const currentSavings = Number(loadedTx?.member_savings_balance || 0);
    const isTxPosted = loadedTx?.status === "POSTED";

    return (
        <FinanceLayout title="Reversals & Adjustments">
            {/* Immutable Policy Banner */}
            <AlertBanner
                type="info"
                title="Immutable Ledger Policy"
                message="Posted transactions are never deleted or overwritten. Every reversal or adjustment creates a linked correction entry (ADJ-YYYY-NNNN) that preserves the original transaction record for audit compliance."
                className="mb-5"
            />

            {/* View Switcher Bar */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab("request")}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${activeTab === "request"
                                ? "bg-[#1D5BB8] text-white shadow-sm"
                                : "text-slate-600 hover:bg-slate-100 hover:text-[#0F294A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                            }`}
                    >
                        <FilePlus2 className="h-4 w-4" />
                        New Reversal Request
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("register")}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${activeTab === "register"
                                ? "bg-[#1D5BB8] text-white shadow-sm"
                                : "text-slate-600 hover:bg-slate-100 hover:text-[#0F294A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                            }`}
                    >
                        <ClipboardCheck className="h-4 w-4" />
                        Approval Queue &amp; Register
                        <span
                            className={`ml-0.5 inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${activeTab === "register"
                                    ? "bg-white/20 text-white"
                                    : pendingCount > 0
                                        ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/50 dark:text-amber-300"
                                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                        >
                            {pendingCount > 0 ? `${pendingCount} pending` : register.length}
                        </span>
                    </button>
                </div>

                {activeTab === "register" && (
                    <button
                        type="button"
                        onClick={loadRegister}
                        disabled={registerLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <RotateCcw className={`h-3.5 w-3.5 ${registerLoading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                )}
            </div>

            {/* ================= TAB 1: NEW REVERSAL REQUEST ================= */}
            {activeTab === "request" && (
                <>
                    {/* Step 1: Locate Original Posted Transaction */}
                    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                    1. Locate Original Posted Transaction
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Search by transaction reference (e.g. SAV-2026-0004) or external payment receipt.
                                </p>
                            </div>
                            <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                                Original Record Preserved
                            </span>
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row">
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={lookupRef}
                                    onChange={(e) => {
                                        setLookupRef(e.target.value);
                                        if (lookupError) setLookupError("");
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            handleLookup();
                                        }
                                    }}
                                    placeholder="Enter transaction reference or M-Pesa receipt..."
                                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-medium text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => handleLookup()}
                                disabled={lookupLoading}
                                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:opacity-60 cursor-pointer"
                            >
                                {lookupLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                                Load Transaction
                            </button>
                        </div>

                        {lookupError && (
                            <AlertBanner
                                type="error"
                                title="Transaction Lookup Failed"
                                message={lookupError}
                                dismissible
                                onDismiss={() => setLookupError("")}
                                className="mt-4"
                            />
                        )}

                        {loadedTx && (
                            <>
                                {loadedTx.status !== "POSTED" && (
                                    <AlertBanner
                                        type="warning"
                                        title="Transaction Not Eligible for Reversal"
                                        message={`This transaction currently has status ${loadedTx.status}. Only POSTED transactions can be reversed or adjusted.`}
                                        className="mt-4"
                                    />
                                )}

                                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Original Reference
                                        </p>
                                        <p className="mt-0.5 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                                            {loadedTx.transaction_number}
                                        </p>
                                        <p className="text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                            {loadedTx.status} · {formatDateTime(loadedTx.transaction_date)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Member
                                        </p>
                                        <p className="mt-0.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                                            {loadedTx.member_name}
                                        </p>
                                        <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                            {loadedTx.member_number || "Internal"} · {loadedTx.type_label}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Posted Amount &amp; Channel
                                        </p>
                                        <p className="mt-0.5 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                                            {formatKsh(loadedTx.amount)}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            {loadedTx.channel}
                                            {loadedTx.external_reference
                                                ? ` · ${loadedTx.external_reference}`
                                                : ""}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Linked Correction Status
                                        </p>
                                        {loadedTx.linked_correction ? (
                                            <>
                                                <p className="mt-0.5 text-sm font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                                    {loadedTx.linked_correction.transaction_number}
                                                </p>
                                                <div className="mt-1">
                                                    <StatusBadge status={loadedTx.linked_correction.status} />
                                                </div>
                                            </>
                                        ) : (
                                            <p className="mt-0.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                                                None linked yet
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </>
                        )}
                    </section>

                    {/* Step 2 & Pre-Submission Preview */}
                    <form
                        onSubmit={handleSubmit}
                        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
                        noValidate
                    >
                        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                            <h2 className="border-b border-slate-100 pb-3 text-base font-semibold text-[#0F294A] dark:border-slate-800 dark:text-white">
                                2. Create Linked Correction Entry
                            </h2>

                            {submitError && (
                                <AlertBanner
                                    type="error"
                                    title="Correction Request Rejected"
                                    message={submitError}
                                    dismissible
                                    onDismiss={() => setSubmitError("")}
                                />
                            )}

                            {submitSuccess && (
                                <AlertBanner
                                    type="success"
                                    title="Reversal Request Queued"
                                    message={submitSuccess}
                                    actionLabel="View Approval Queue"
                                    onAction={() => setActiveTab("register")}
                                    dismissible
                                    onDismiss={() => setSubmitSuccess("")}
                                />
                            )}

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Correction Type
                                    </label>
                                    <select
                                        value={corrType}
                                        onChange={(e) => handleCorrectionTypeChange(e.target.value)}
                                        disabled={!loadedTx || !isTxPosted}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                                    >
                                        {CORRECTION_TYPES.map((ct) => (
                                            <option key={ct.value} value={ct.value}>
                                                {ct.value === "FULL_REVERSAL" && loadedTx
                                                    ? `${ct.label} (${formatKsh(loadedTx.amount)})`
                                                    : ct.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                        Adjustment Amount (KSh)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        step="any"
                                        value={adjAmount}
                                        onChange={(e) => {
                                            setAdjAmount(e.target.value);
                                            if (fieldErrors.amount) {
                                                setFieldErrors((prev) => ({
                                                    ...prev,
                                                    amount: undefined,
                                                }));
                                            }
                                        }}
                                        disabled={!loadedTx || !isTxPosted || corrType === "FULL_REVERSAL"}
                                        placeholder="e.g. 15000"
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                                    />
                                    <FieldError
                                        message={fieldErrors.amount}
                                        helperText={
                                            corrType === "FULL_REVERSAL" && loadedTx
                                                ? "Locked to full original posted amount."
                                                : loadedTx
                                                    ? `Max: ${formatKsh(loadedTx.amount)}`
                                                    : undefined
                                        }
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Required Reason &amp; Audit Justification
                                </label>
                                <textarea
                                    rows={3}
                                    value={reason}
                                    onChange={(e) => {
                                        setReason(e.target.value);
                                        if (fieldErrors.reason) {
                                            setFieldErrors((prev) => ({
                                                ...prev,
                                                reason: undefined,
                                            }));
                                        }
                                        if (submitSuccess) setSubmitSuccess("");
                                    }}
                                    disabled={!loadedTx || !isTxPosted}
                                    placeholder="Explain clearly why this transaction requires reversal or adjustment (min 10 characters)..."
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                                />
                                <FieldError
                                    message={fieldErrors.reason}
                                    helperText={`${reason.trim().length}/400 characters (minimum 10)`}
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Supporting Document / External Reference
                                </label>
                                <input
                                    type="text"
                                    value={supportRef}
                                    onChange={(e) => {
                                        setSupportRef(e.target.value);
                                        if (fieldErrors.supporting_reference) {
                                            setFieldErrors((prev) => ({
                                                ...prev,
                                                supporting_reference: undefined,
                                            }));
                                        }
                                    }}
                                    disabled={!loadedTx || !isTxPosted}
                                    placeholder="Optional e.g. MPESA-STMT-2026-12-29 · Ref TLK9821440"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:disabled:bg-slate-800/50"
                                />
                                <FieldError message={fieldErrors.supporting_reference} />
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={handleResetForm}
                                    disabled={submitting}
                                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Clear
                                </button>
                                <button
                                    type="submit"
                                    disabled={!loadedTx || !isTxPosted || submitting}
                                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                                >
                                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                    Submit for Approval
                                </button>
                            </div>
                        </section>

                        {/* Pre-Submission Effect Preview */}
                        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                                <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                    Pre-Submission Effect Preview
                                </h3>
                                <span className="rounded-full bg-[#E6F0FA] px-2.5 py-0.5 text-[10px] font-semibold text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                                    Draft Preview
                                </span>
                            </div>

                            {!loadedTx ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Load a posted transaction in Step 1 to preview the member savings impact
                                    and audit link before submitting.
                                </p>
                            ) : (
                                <>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Balances only update after a second supervisor approves and posts the
                                        linked correction entry.
                                    </p>

                                    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                                        <p className="font-semibold text-[#0F294A] dark:text-white">
                                            {loadedTx.member_name} · Savings Account
                                        </p>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Current Posted
                                            </span>
                                            <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKsh(currentSavings)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Estimated After Reversal
                                            </span>
                                            <span className="font-bold tabular-nums text-[#BF0715] dark:text-red-400">
                                                {formatKsh(Math.max(0, currentSavings - numericAdj))}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                                        <p className="font-semibold text-[#0F294A] dark:text-white">
                                            Proposed Entry Summary
                                        </p>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Original Amount
                                            </span>
                                            <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKsh(loadedTx.amount)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-slate-500 dark:text-slate-400">
                                                Correction Amount
                                            </span>
                                            <span className="font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                                {formatKsh(numericAdj)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                                        <p className="font-semibold text-[#0F294A] dark:text-white">
                                            Audit Trail Guarantee
                                        </p>
                                        <p className="mt-1">
                                            Original Ref: {loadedTx.transaction_number} (Retained)
                                            <br />
                                            Linked Correction:{" "}
                                            {loadedTx.linked_correction
                                                ? `${loadedTx.linked_correction.transaction_number} (${loadedTx.linked_correction.status})`
                                                : "New ADJ-YYYY-NNNN (Pending Approval)"}
                                        </p>
                                    </div>
                                </>
                            )}
                        </section>
                    </form>
                </>
            )}

            {/* ================= TAB 2: APPROVAL QUEUE & REGISTER ================= */}
            {activeTab === "register" && (
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    {/* Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                        <div>
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Linked Reversals &amp; Adjustments Register
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Showing {filteredRegister.length} of {register.length} recorded correction
                                entries · {pendingCount} pending supervisor approval
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <label
                                htmlFor="rev-page-size"
                                className="text-xs font-medium text-slate-500 dark:text-slate-400"
                            >
                                Rows:
                            </label>
                            <select
                                id="rev-page-size"
                                value={pageSize}
                                onChange={(e) => setPageSize(Number(e.target.value))}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                {PAGE_SIZE_OPTIONS.map((sz) => (
                                    <option key={sz} value={sz}>
                                        {sz}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Dedicated Filter Bar */}
                    <div className="border-b border-slate-100 bg-[#F8FAFC] px-6 py-4 dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            <div className="relative sm:col-span-2 lg:col-span-2">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={regSearch}
                                    onChange={(e) => setRegSearch(e.target.value)}
                                    placeholder="Search ADJ ref, original ref, member, or staff..."
                                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                            </div>
                            <select
                                value={regStatus}
                                onChange={(e) => setRegStatus(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                                {REGISTER_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={regType}
                                onChange={(e) => setRegType(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            >
                                {REGISTER_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    disabled={!hasActiveFilters}
                                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Reset Filters
                                </button>
                            </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                                <label
                                    htmlFor="rev-date-from"
                                    className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                                >
                                    From Date
                                </label>
                                <input
                                    id="rev-date-from"
                                    type="date"
                                    value={regDateFrom}
                                    onChange={(e) => setRegDateFrom(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                            </div>
                            <div>
                                <label
                                    htmlFor="rev-date-to"
                                    className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                                >
                                    To Date
                                </label>
                                <input
                                    id="rev-date-to"
                                    type="date"
                                    value={regDateTo}
                                    onChange={(e) => setRegDateTo(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                />
                            </div>
                        </div>
                    </div>

                    {registerError && (
                        <div className="p-4">
                            <AlertBanner
                                type="error"
                                title="Could Not Load Register"
                                message={registerError}
                                actionLabel="Retry"
                                onAction={loadRegister}
                            />
                        </div>
                    )}

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                                <tr>
                                    <th className="px-5 py-3">Correction Ref</th>
                                    <th className="px-5 py-3">Original Ref</th>
                                    <th className="px-5 py-3">Member</th>
                                    <th className="px-5 py-3">Type</th>
                                    <th className="px-5 py-3 text-right">Amount</th>
                                    <th className="px-5 py-3">Requested By</th>
                                    <th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {registerLoading ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                            Loading reversals register...
                                        </td>
                                    </tr>
                                ) : paginatedRegister.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            {hasActiveFilters
                                                ? "No reversal requests match your current filters."
                                                : "No reversal or adjustment requests have been recorded yet."}
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedRegister.map((row) => (
                                        <tr
                                            key={row.id || row.corr_ref}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="px-5 py-3.5 font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                                {row.corr_ref}
                                            </td>
                                            <td className="px-5 py-3.5 font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                                {row.orig_ref}
                                            </td>
                                            <td className="px-5 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                                {row.member}
                                            </td>
                                            <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                                                {row.type}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKsh(row.amount)}
                                            </td>
                                            <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                                                {row.requested_by}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <StatusBadge status={row.status} />
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => openReviewModal(row)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#1D5BB8] hover:bg-[#E6F0FA] cursor-pointer dark:border-slate-700 dark:text-blue-400 dark:hover:bg-blue-950/40"
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    {row.status === "PENDING" ? "Review" : "View"}
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Footer */}
                    {!registerLoading && filteredRegister.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            <span>
                                Showing{" "}
                                <strong className="text-[#0F294A] dark:text-white">
                                    {(safePage - 1) * pageSize + 1}–
                                    {Math.min(safePage * pageSize, filteredRegister.length)}
                                </strong>{" "}
                                of{" "}
                                <strong className="text-[#0F294A] dark:text-white">
                                    {filteredRegister.length}
                                </strong>
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    disabled={safePage <= 1}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-[#0F294A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                    Prev
                                </button>
                                <span className="font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                    Page {safePage} of {totalPages}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    disabled={safePage >= totalPages}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-[#0F294A] hover:bg-slate-50 disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                    Next
                                    <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* Review / Decide Modal (Wider Layout) */}
            {selectedRow && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                    onClick={closeReviewModal}
                >
                    <div
                        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <div>
                                <h3 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    {selectedRow.corr_ref}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Linked to original ref {selectedRow.orig_ref}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeReviewModal}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-4 overflow-y-auto p-6 text-sm">
                            <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#F8FAFC] p-5 sm:grid-cols-3 dark:bg-slate-800/60">
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Member
                                    </p>
                                    <p className="mt-0.5 font-semibold text-[#0F294A] dark:text-white">
                                        {selectedRow.member}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Amount
                                    </p>
                                    <p className="mt-0.5 font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {formatKsh(selectedRow.amount)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Status
                                    </p>
                                    <div className="mt-1">
                                        <StatusBadge status={selectedRow.status} />
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Type
                                    </p>
                                    <p className="mt-0.5 font-medium text-slate-700 dark:text-slate-300">
                                        {selectedRow.type}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Requested By
                                    </p>
                                    <p className="mt-0.5 font-medium text-slate-700 dark:text-slate-300">
                                        {selectedRow.requested_by}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Created At
                                    </p>
                                    <p className="mt-0.5 font-medium tabular-nums text-slate-700 dark:text-slate-300">
                                        {formatDateTime(selectedRow.created_at)}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Audit Justification &amp; Support Ref
                                </p>
                                <p className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    {selectedRow.description || "No description recorded."}
                                </p>
                            </div>

                            {selectedRow.status === "PENDING" && (
                                <>
                                    <AlertBanner
                                        type="warning"
                                        title="Maker-Checker Control"
                                        message="A second supervisor (or Administrator) must approve this entry. On full reversal approval, the original transaction is marked REVERSED and an offsetting balanced journal entry is posted."
                                    />

                                    <div>
                                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                            Supervisor Decision Reason (Required)
                                        </label>
                                        <textarea
                                            rows={3}
                                            value={decisionReason}
                                            onChange={(e) => {
                                                setDecisionReason(e.target.value);
                                                if (decisionError) setDecisionError("");
                                            }}
                                            placeholder="Enter approval or rejection notes (min 5 characters)..."
                                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                        />
                                    </div>

                                    {decisionError && (
                                        <AlertBanner
                                            type="error"
                                            title="Decision Blocked"
                                            message={decisionError}
                                            dismissible
                                            onDismiss={() => setDecisionError("")}
                                        />
                                    )}
                                </>
                            )}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={closeReviewModal}
                                disabled={deciding}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Close
                            </button>
                            {selectedRow.status === "PENDING" && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => handleDecision("REJECTED")}
                                        disabled={deciding}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-[#BF0715] hover:bg-red-100 disabled:opacity-50 cursor-pointer dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                                    >
                                        <XCircle className="h-4 w-4" />
                                        Reject
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDecision("APPROVED")}
                                        disabled={deciding}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#006D30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005525] disabled:opacity-50 cursor-pointer"
                                    >
                                        {deciding ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <CheckCircle2 className="h-4 w-4" />
                                        )}
                                        Approve &amp; Post
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </FinanceLayout>
    );
}