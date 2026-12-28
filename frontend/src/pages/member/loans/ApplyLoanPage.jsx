import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle,
    CheckCircle2,
    FileText,
    FileUp,
    Loader2,
    Paperclip,
    Plus,
    RefreshCw,
    Search,
    Send,
    ShieldCheck,
    Trash2,
    Users,
} from "lucide-react";
import MemberLayout from "../../../components/MemberLayout";
import AlertBanner from "../../../components/alerts/AlertBanner";
import { apiRequest, getToken } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

const PURPOSE_OPTIONS = [
    { value: "VEHICLE_REPAIR", label: "Vehicle Repair / Maintenance" },
    { value: "ASSET_ACQUISITION", label: "Vehicle / Asset Acquisition" },
    { value: "WORKING_CAPITAL", label: "Working Capital / Route Operations" },
    { value: "SCHOOL_FEES", label: "School Fees" },
    { value: "EMERGENCY", label: "Emergency" },
    { value: "OTHER", label: "Other Purpose" },
];

const DOCUMENT_SLOTS = [
    {
        key: "MPESA_BANK_STATEMENT",
        label: "Certified 6-Month Bank & M-Pesa Statement",
        hint: "PDF, JPG, or PNG · Max 5 MB",
        required: true,
    },
    {
        key: "INCOME_VERIFICATION",
        label: "Payslip / Income Verification",
        hint: "Recent payslip or verified daily collection record",
        required: true,
    },
    {
        key: "GUARANTOR_CONSENT",
        label: "Guarantor Signed Consent Form(s)",
        hint: "Signed copy confirming guarantor commitment",
        required: true,
    },
    {
        key: "PSV_INSURANCE",
        label: "PSV Insurance Certificate",
        hint: "Optional — recommended for matatu/vehicle operators",
        required: false,
    },
    {
        key: "LOGBOOK_OR_PROFORMA",
        label: "Logbook / Proforma Invoice",
        hint: "Optional — recommended for repair or asset loans",
        required: false,
    },
];

const STANDARD_TERMS = [1, 2, 3, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60];
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

function formatKSh(value) {
    const num = Number(value) || 0;
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatBytes(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFrequency(freq) {
    if (!freq) return "—";
    return freq
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatInterestMethod(method) {
    if (!method) return "reducing balance";
    return method.toLowerCase().replace(/_/g, " ");
}

function buildTermOptions(minTerm, maxTerm) {
    const min = Math.max(1, Number(minTerm) || 1);
    const max = Math.max(min, Number(maxTerm) || min);
    const set = new Set([min, max]);
    for (const t of STANDARD_TERMS) {
        if (t >= min && t <= max) set.add(t);
    }
    return Array.from(set).sort((a, b) => a - b);
}

async function uploadApplicationDocument(applicationId, documentType, file) {
    const formData = new FormData();
    formData.append("document_type", documentType);
    formData.append("file", file);

    const token = getToken();
    const res = await fetch(
        `${API_BASE}/api/loans/applications/${applicationId}/documents`,
        {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData,
        }
    );

    if (!res.ok) {
        let detail = "Document upload failed.";
        try {
            const errBody = await res.json();
            detail = errBody?.detail || detail;
        } catch {
            // keep default
        }
        throw new Error(detail);
    }
    return res.json();
}

export default function ApplyLoanPage() {
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [savingsBalance, setSavingsBalance] = useState(0);
    const [products, setProducts] = useState([]);

    const [selectedVersionId, setSelectedVersionId] = useState("");
    const [amount, setAmount] = useState("");
    const [termMonths, setTermMonths] = useState("");
    const [purposeCode, setPurposeCode] = useState("VEHICLE_REPAIR");
    const [purposeDetails, setPurposeDetails] = useState("");
    const [declaredMonthlyIncome, setDeclaredMonthlyIncome] = useState("");
    const [incomeSource, setIncomeSource] = useState("");

    const [candidates, setCandidates] = useState([]);
    const [candidateQuery, setCandidateQuery] = useState("");
    const [loadingCandidates, setLoadingCandidates] = useState(false);
    const [selectedGuarantors, setSelectedGuarantors] = useState([]);

    const [documents, setDocuments] = useState({});

    const [formError, setFormError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submittedResult, setSubmittedResult] = useState(null);

    const fetchProducts = async () => {
        setLoading(true);
        setLoadError("");
        try {
            const data = await apiRequest("/api/loans/products");
            const list = Array.isArray(data?.products) ? data.products : [];
            setSavingsBalance(Number(data?.member_normal_savings) || 0);
            setProducts(list);

            if (list.length > 0) {
                const first = list[0];
                setSelectedVersionId(String(first.loan_product_version_id));
                const terms = buildTermOptions(
                    first.minimum_term_months,
                    first.maximum_term_months
                );
                setTermMonths(
                    String(terms[terms.length - 1] || first.maximum_term_months)
                );
            }
        } catch (err) {
            const msg = err?.message || "Failed to load loan products.";
            setLoadError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    };

    const fetchCandidates = async (searchTerm = "") => {
        setLoadingCandidates(true);
        try {
            const params = new URLSearchParams();
            if (searchTerm.trim()) params.set("q", searchTerm.trim());
            params.set("limit", "20");
            const data = await apiRequest(
                `/api/loans/guarantor-candidates?${params.toString()}`
            );
            setCandidates(Array.isArray(data?.items) ? data.items : []);
        } catch {
            setCandidates([]);
        } finally {
            setLoadingCandidates(false);
        }
    };

    useEffect(() => {
        fetchProducts();
        fetchCandidates("");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchCandidates(candidateQuery);
        }, 250);
        return () => clearTimeout(timer);
    }, [candidateQuery]);

    const selectedProduct = useMemo(() => {
        if (!products.length) return null;
        return (
            products.find(
                (p) => String(p.loan_product_version_id) === String(selectedVersionId)
            ) || products[0]
        );
    }, [products, selectedVersionId]);

    const termOptions = useMemo(() => {
        if (!selectedProduct) return [];
        return buildTermOptions(
            selectedProduct.minimum_term_months,
            selectedProduct.maximum_term_months
        );
    }, [selectedProduct]);

    const effectiveMaxAmount = useMemo(() => {
        if (!selectedProduct) return 0;
        const productMax = Number(selectedProduct.maximum_amount) || 0;
        const estFromSavings = Number(selectedProduct.estimated_limit_from_savings);
        if (!Number.isNaN(estFromSavings) && estFromSavings > 0) {
            return productMax > 0
                ? Math.min(productMax, estFromSavings)
                : estFromSavings;
        }
        return productMax;
    }, [selectedProduct]);

    const requiredGuarantors = Number(selectedProduct?.required_guarantor_count) || 0;
    const numericAmount = Number(amount) || 0;

    const handleProductChange = (versionId) => {
        setSelectedVersionId(versionId);
        setFormError("");
        setSubmittedResult(null);

        const nextProduct = products.find(
            (p) => String(p.loan_product_version_id) === String(versionId)
        );
        if (nextProduct) {
            const nextTerms = buildTermOptions(
                nextProduct.minimum_term_months,
                nextProduct.maximum_term_months
            );
            const currentTerm = Number(termMonths);
            if (!nextTerms.includes(currentTerm)) {
                setTermMonths(String(nextTerms[nextTerms.length - 1]));
            }
        }
    };

    const handleAddGuarantor = (candidate) => {
        if (selectedGuarantors.some((g) => g.member_id === candidate.member_id)) {
            return;
        }
        setSelectedGuarantors((prev) => [
            ...prev,
            {
                member_id: candidate.member_id,
                member_number: candidate.member_number,
                full_name: candidate.full_name,
                guarantee_amount: "",
            },
        ]);
        setFormError("");
    };

    const handleRemoveGuarantor = (memberId) => {
        setSelectedGuarantors((prev) =>
            prev.filter((g) => g.member_id !== memberId)
        );
    };

    const handleGuarantorAmountChange = (memberId, value) => {
        setSelectedGuarantors((prev) =>
            prev.map((g) =>
                g.member_id === memberId ? { ...g, guarantee_amount: value } : g
            )
        );
    };

    const handleFileChange = (slotKey, file) => {
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            setFormError("Each file must be 5 MB or smaller.");
            return;
        }
        setDocuments((prev) => ({ ...prev, [slotKey]: file }));
        setFormError("");
    };

    const handleRemoveFile = (slotKey) => {
        setDocuments((prev) => {
            const next = { ...prev };
            delete next[slotKey];
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError("");
        setSubmittedResult(null);

        if (!selectedProduct) {
            setFormError("Please select an active loan product.");
            return;
        }

        const minAmt = Number(selectedProduct.minimum_amount) || 0;
        const maxAmt = Number(selectedProduct.maximum_amount) || 0;

        if (!numericAmount || numericAmount <= 0) {
            setFormError("Please enter a valid requested loan amount.");
            return;
        }
        if (minAmt > 0 && numericAmount < minAmt) {
            setFormError(
                `Requested amount must be at least ${formatKSh(minAmt)} for ${selectedProduct.product_name}.`
            );
            return;
        }
        if (effectiveMaxAmount > 0 && numericAmount > effectiveMaxAmount) {
            setFormError(
                `Requested amount exceeds your current estimated limit of ${formatKSh(effectiveMaxAmount)} for ${selectedProduct.product_name}.`
            );
            return;
        }
        if (maxAmt > 0 && numericAmount > maxAmt) {
            setFormError(
                `Requested amount exceeds the product maximum of ${formatKSh(maxAmt)}.`
            );
            return;
        }
        if (!termMonths) {
            setFormError("Please select a repayment term.");
            return;
        }
        if (!purposeCode) {
            setFormError("Please select a loan purpose.");
            return;
        }
        if (selectedGuarantors.length < requiredGuarantors) {
            setFormError(
                `${selectedProduct.product_name} requires at least ${requiredGuarantors} guarantor(s). You have selected ${selectedGuarantors.length}.`
            );
            return;
        }

        const missingDocs = DOCUMENT_SLOTS.filter(
            (slot) => slot.required && !documents[slot.key]
        );
        if (missingDocs.length > 0) {
            setFormError(
                `Please attach all required documents: ${missingDocs
                    .map((d) => d.label)
                    .join(", ")}.`
            );
            return;
        }

        const payload = {
            loan_product_version_id: Number(selectedProduct.loan_product_version_id),
            requested_amount: numericAmount,
            requested_term_months: Number(termMonths),
            purpose_code: purposeCode,
            purpose_details: purposeDetails.trim() || undefined,
            declared_monthly_income: declaredMonthlyIncome
                ? Number(declaredMonthlyIncome)
                : undefined,
            income_source: incomeSource.trim() || undefined,
            guarantors: selectedGuarantors.map((g) => ({
                guarantor_member_id: Number(g.member_id),
                ...(g.guarantee_amount
                    ? { guarantee_amount: Number(g.guarantee_amount) }
                    : {}),
            })),
        };

        setSubmitting(true);
        try {
            const res = await apiRequest("/api/loans/applications", {
                method: "POST",
                body: JSON.stringify(payload),
            });

            const docEntries = Object.entries(documents);
            let uploadedCount = 0;
            const failedUploads = [];

            for (const [docType, file] of docEntries) {
                try {
                    await uploadApplicationDocument(
                        res.loan_application_id,
                        docType,
                        file
                    );
                    uploadedCount += 1;
                } catch (uploadErr) {
                    failedUploads.push(
                        `${file.name} (${uploadErr?.message || "failed"})`
                    );
                }
            }

            setSubmittedResult({
                ...res,
                uploadedCount,
                failedUploads,
            });

            if (failedUploads.length > 0) {
                toast.warning(
                    "Submitted with upload warning",
                    `${res.application_number} saved, but ${failedUploads.length} file(s) failed to upload.`
                );
            } else {
                toast.success(
                    "Application submitted",
                    `Reference ${res.application_number} created with ${uploadedCount} supporting document(s).`
                );
            }

            setAmount("");
            setPurposeDetails("");
            setDeclaredMonthlyIncome("");
            setIncomeSource("");
            setSelectedGuarantors([]);
            setDocuments({});
        } catch (err) {
            const msg = err?.message || "Could not submit your loan application.";
            setFormError(msg);
            toast.error("Submission failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const availableCandidates = candidates.filter(
        (c) => !selectedGuarantors.some((g) => g.member_id === c.member_id)
    );

    return (
        <MemberLayout title="Apply for a Loan">
            <div className="space-y-5 max-w-4xl">
                {/* Breadcrumb & Intro */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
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
                                Apply for a Loan
                            </span>
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            Terms, limits, fees, and guarantor rules are loaded directly from active SACCO loan products.
                        </p>
                    </div>
                    <Link
                        to="/member/loans/applications"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D5BB8] dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                        <FileText className="w-3.5 h-3.5" />
                        View My Applications
                    </Link>
                </div>

                {loadError && (
                    <AlertBanner
                        type="error"
                        title="Could not load loan products"
                        message={loadError}
                    />
                )}

                {formError && (
                    <AlertBanner
                        type="error"
                        title="Please check your application"
                        message={formError}
                        dismissible
                        onDismiss={() => setFormError("")}
                    />
                )}

                {submittedResult && (
                    <AlertBanner
                        type={
                            submittedResult.failedUploads?.length > 0
                                ? "warning"
                                : "success"
                        }
                        title={`Application Submitted — ${submittedResult.application_number}`}
                        message={
                            submittedResult.failedUploads?.length > 0
                                ? `${submittedResult.product_name} saved with ${submittedResult.uploadedCount} document(s). Failed: ${submittedResult.failedUploads.join(", ")}.`
                                : `${submittedResult.product_name} submitted with ${submittedResult.uploadedCount} document(s) ready for Credit Officer review.`
                        }
                        dismissible
                        onDismiss={() => setSubmittedResult(null)}
                    />
                )}

                {loading ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1D5BB8]" />
                        <p className="text-sm">
                            Loading active loan products and savings limit…
                        </p>
                    </div>
                ) : products.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
                        <AlertCircle className="w-7 h-7 mx-auto text-slate-400" />
                        <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                            No active loan products available right now
                        </p>
                        <button
                            type="button"
                            onClick={fetchProducts}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Retry
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-5">
                        {/* Section 1: Select Loan Product */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-3">
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                1. Select Loan Product
                            </h2>

                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    Loan Product <span className="text-[#BF0715]">*</span>
                                </label>
                                <select
                                    value={selectedVersionId}
                                    onChange={(e) => handleProductChange(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                >
                                    {products.map((p) => (
                                        <option
                                            key={p.loan_product_version_id}
                                            value={String(p.loan_product_version_id)}
                                        >
                                            {p.product_name} (v{p.version_number} · Up to{" "}
                                            {p.maximum_savings_multiplier}× savings ·{" "}
                                            {p.annual_interest_rate}% p.a.)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {selectedProduct && (
                                <>
                                    <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                        {selectedProduct.description && (
                                            <p className="mb-2 text-[#0F294A] dark:text-slate-200 font-medium">
                                                {selectedProduct.description}
                                            </p>
                                        )}
                                        Based on your normal savings of{" "}
                                        <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                            {formatKSh(savingsBalance)}
                                        </strong>
                                        , your estimated limit is{" "}
                                        <strong className="tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                            {formatKSh(effectiveMaxAmount)}
                                        </strong>{" "}
                                        ({selectedProduct.maximum_savings_multiplier}× savings,{" "}
                                        {selectedProduct.annual_interest_rate}% p.a.{" "}
                                        {formatInterestMethod(selectedProduct.interest_method)}).
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                                        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Product Limits
                                            </p>
                                            <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums mt-0.5">
                                                {formatKSh(selectedProduct.minimum_amount)} –{" "}
                                                {formatKSh(selectedProduct.maximum_amount)}
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Repayment Frequency
                                            </p>
                                            <p className="font-semibold text-[#0F294A] dark:text-white mt-0.5">
                                                {formatFrequency(selectedProduct.repayment_frequency)}
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Fees (Processing / Ins.)
                                            </p>
                                            <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums mt-0.5">
                                                {formatKSh(selectedProduct.processing_fee)} /{" "}
                                                {formatKSh(selectedProduct.insurance_fee)}
                                            </p>
                                        </div>
                                        <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5">
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Waiting Period / Guarantors
                                            </p>
                                            <p className="font-semibold text-[#0F294A] dark:text-white tabular-nums mt-0.5">
                                                {selectedProduct.eligibility_wait_days ?? 0} days ·{" "}
                                                {requiredGuarantors} required
                                            </p>
                                        </div>
                                    </div>
                                </>
                            )}
                        </section>

                        {/* Section 2: Amount, Purpose & Term */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                2. Amount, Purpose & Term
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Requested Amount (KSh) <span className="text-[#BF0715]">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        min={selectedProduct?.minimum_amount || 1}
                                        max={effectiveMaxAmount || undefined}
                                        step="100"
                                        value={amount}
                                        onChange={(e) => {
                                            setAmount(e.target.value);
                                            setFormError("");
                                        }}
                                        placeholder={`Min ${Number(
                                            selectedProduct?.minimum_amount || 0
                                        ).toLocaleString()}`}
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Repayment Term <span className="text-[#BF0715]">*</span>
                                    </label>
                                    <select
                                        value={termMonths}
                                        onChange={(e) => setTermMonths(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    >
                                        {termOptions.map((t) => (
                                            <option key={t} value={String(t)}>
                                                {t} {t === 1 ? "Month" : "Months"}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Loan Purpose Category <span className="text-[#BF0715]">*</span>
                                    </label>
                                    <select
                                        value={purposeCode}
                                        onChange={(e) => setPurposeCode(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    >
                                        {PURPOSE_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Purpose Details (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={purposeDetails}
                                        onChange={(e) => setPurposeDetails(e.target.value)}
                                        placeholder="e.g. Engine overhaul for KDA 482B"
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Declared Monthly Income (KSh, Optional)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="500"
                                        value={declaredMonthlyIncome}
                                        onChange={(e) => setDeclaredMonthlyIncome(e.target.value)}
                                        placeholder="e.g. 65000"
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                        Income Source (Optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={incomeSource}
                                        onChange={(e) => setIncomeSource(e.target.value)}
                                        placeholder="e.g. Matatu daily collections"
                                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                    />
                                </div>
                            </div>
                        </section>

                        {/* Section 3: Guarantors & Supporting Documents */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-5">
                            {/* Guarantors */}
                            <div className="space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white flex items-center gap-2">
                                            <Users className="w-4 h-4 text-[#1D5BB8]" />
                                            3. Guarantors ({selectedGuarantors.length} /{" "}
                                            {requiredGuarantors} required)
                                        </h2>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {selectedProduct?.guarantor_can_have_active_loan
                                                ? "Active SACCO members may act as guarantors even with an existing active loan."
                                                : "Selected guarantors must meet active SACCO eligibility criteria."}
                                        </p>
                                    </div>
                                    {selectedGuarantors.length >= requiredGuarantors && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] dark:bg-green-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:text-green-300">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            Requirement met
                                        </span>
                                    )}
                                </div>

                                {selectedGuarantors.length > 0 && (
                                    <div className="space-y-2">
                                        {selectedGuarantors.map((g, idx) => (
                                            <div
                                                key={g.member_id}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-green-200 dark:border-green-900/50 bg-green-50/50 dark:bg-green-950/20 px-3.5 py-2.5"
                                            >
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                                        Guarantor #{idx + 1}: {g.full_name}
                                                    </p>
                                                    <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                                        Member No. {g.member_number}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="100"
                                                        value={g.guarantee_amount}
                                                        onChange={(e) =>
                                                            handleGuarantorAmountChange(
                                                                g.member_id,
                                                                e.target.value
                                                            )
                                                        }
                                                        placeholder="Amount (optional)"
                                                        className="w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleRemoveGuarantor(g.member_id)
                                                        }
                                                        className="p-1.5 rounded-md text-slate-400 hover:text-[#BF0715] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                                        aria-label={`Remove ${g.full_name}`}
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="space-y-2.5">
                                    <div className="relative">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                        <input
                                            type="text"
                                            value={candidateQuery}
                                            onChange={(e) => setCandidateQuery(e.target.value)}
                                            placeholder="Search active members by name or member number (e.g. UTM-)"
                                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                        />
                                    </div>

                                    <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                                        {loadingCandidates ? (
                                            <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                                                Searching members…
                                            </div>
                                        ) : availableCandidates.length === 0 ? (
                                            <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                                                No matching active members found.
                                            </div>
                                        ) : (
                                            availableCandidates.map((c) => (
                                                <div
                                                    key={c.member_id}
                                                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                                >
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-medium text-[#0F294A] dark:text-white truncate">
                                                            {c.full_name}
                                                        </p>
                                                        <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                                            {c.member_number}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAddGuarantor(c)}
                                                        className="inline-flex items-center gap-1 rounded-lg bg-[#E6F0FA] dark:bg-blue-950/60 hover:bg-[#d5e6f8] dark:hover:bg-blue-900/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#002E6A] dark:text-blue-300 transition-colors"
                                                    >
                                                        <Plus className="w-3 h-3" />
                                                        Add
                                                    </button>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Supporting Document Uploads */}
                            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    <FileUp className="w-3.5 h-3.5 text-[#1D5BB8]" />
                                    Supporting Document Uploads
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {DOCUMENT_SLOTS.map((slot) => {
                                        const file = documents[slot.key];
                                        return (
                                            <div
                                                key={slot.key}
                                                className={`rounded-xl border p-3.5 transition-colors ${file
                                                        ? "border-green-200 dark:border-green-800/60 bg-green-50/50 dark:bg-green-950/20"
                                                        : "border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40"
                                                    }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <p className="text-xs font-semibold text-[#0F294A] dark:text-white leading-snug">
                                                            {slot.label}{" "}
                                                            {slot.required ? (
                                                                <span className="text-[#BF0715]">*</span>
                                                            ) : (
                                                                <span className="font-normal text-slate-400">
                                                                    (Optional)
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                            {slot.hint}
                                                        </p>
                                                    </div>
                                                    {file && (
                                                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#006D30] dark:text-green-400" />
                                                    )}
                                                </div>

                                                {file ? (
                                                    <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <Paperclip className="w-3.5 h-3.5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-medium text-[#0F294A] dark:text-white truncate">
                                                                    {file.name}
                                                                </p>
                                                                <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                                                                    {formatBytes(file.size)}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveFile(slot.key)}
                                                            className="p-1 rounded-md text-slate-400 hover:text-[#BF0715] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                                            aria-label={`Remove ${slot.label}`}
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="mt-3 flex items-center gap-2.5">
                                                        <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-1.5 text-xs font-semibold text-[#002E6A] dark:text-blue-300 hover:bg-[#d5e6f8] dark:hover:bg-blue-900/60 transition-colors">
                                                            <FileUp className="w-3.5 h-3.5" />
                                                            Choose File
                                                            <input
                                                                type="file"
                                                                accept=".pdf,.jpg,.jpeg,.png"
                                                                className="sr-only"
                                                                onChange={(e) =>
                                                                    handleFileChange(
                                                                        slot.key,
                                                                        e.target.files?.[0]
                                                                    )
                                                                }
                                                            />
                                                        </label>
                                                        <span className="text-xs text-slate-400">
                                                            No file chosen
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        {/* Section 4: Review & Submit */}
                        <section className="rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA]/50 dark:bg-blue-950/25 p-4 sm:p-5 space-y-3">
                            <div className="flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4 text-[#1D5BB8] dark:text-blue-400" />
                                <h2 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                    4. Application Summary
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-[#002E6A] dark:text-blue-100">
                                <p>
                                    <strong>Product:</strong>{" "}
                                    {selectedProduct?.product_name || "—"}
                                </p>
                                <p className="tabular-nums">
                                    <strong>Amount:</strong> {formatKSh(numericAmount)} ·{" "}
                                    {termMonths} Months
                                </p>
                                <p>
                                    <strong>Purpose:</strong>{" "}
                                    {PURPOSE_OPTIONS.find((o) => o.value === purposeCode)
                                        ?.label || purposeCode}
                                </p>
                                <p>
                                    <strong>Documents Attached:</strong>{" "}
                                    {Object.keys(documents).length} file(s) (
                                    {
                                        DOCUMENT_SLOTS.filter(
                                            (s) => s.required && documents[s.key]
                                        ).length
                                    }
                                    /{DOCUMENT_SLOTS.filter((s) => s.required).length} required)
                                </p>
                                <p className="sm:col-span-2">
                                    <strong>Guarantors ({selectedGuarantors.length}):</strong>{" "}
                                    {selectedGuarantors.length > 0
                                        ? selectedGuarantors
                                            .map((g) => `${g.full_name} (${g.member_number})`)
                                            .join(", ")
                                        : "None selected yet"}
                                </p>
                            </div>

                            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                                <Link
                                    to="/member/loans/applications"
                                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                >
                                    Cancel
                                </Link>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] disabled:opacity-60 disabled:cursor-not-allowed px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                                >
                                    {submitting ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Send className="w-4 h-4" />
                                    )}
                                    {submitting
                                        ? "Submitting & Uploading…"
                                        : "Submit Application"}
                                </button>
                            </div>
                        </section>
                    </form>
                )}
            </div>
        </MemberLayout>
    );
}