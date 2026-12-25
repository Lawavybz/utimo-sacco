import { useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertCircle,
    CheckCircle2,
    FileText,
    FileUp,
    Info,
    Paperclip,
    Save,
    Send,
    ShieldCheck,
    Trash2,
    Users,
} from "lucide-react";
import MemberLayout from "../../../components/MemberLayout";

const SAVINGS_BALANCE = 485200;

const LOAN_PRODUCTS = [
    {
        id: "development",
        name: "Development Loan",
        multiplier: 3,
        rate: "12% p.a. reducing",
        maxTerm: 36,
        label: "Development Loan (Up to 3× savings · 12% p.a.)",
    },
    {
        id: "vehicle-repair",
        name: "Vehicle Repair Loan",
        multiplier: 1.5,
        rate: "14% p.a. reducing",
        maxTerm: 18,
        label: "Vehicle Repair Loan (Up to 1.5× savings · 14% p.a.)",
    },
    {
        id: "emergency",
        name: "Emergency Loan",
        multiplier: 1,
        rate: "12% p.a. reducing",
        maxTerm: 12,
        label: "Emergency Loan (Up to 1× savings · 12% p.a.)",
    },
    {
        id: "school-fees",
        name: "School Fees Loan",
        multiplier: 1,
        rate: "10% p.a. reducing",
        maxTerm: 12,
        label: "School Fees Loan (Up to 1× savings · 10% p.a.)",
    },
];

const TERM_OPTIONS = [6, 12, 18, 24, 36];

const LINKED_VEHICLES = [
    { plate: "KDA 482B", desc: "Toyota Hiace (14-Seater) · Route 105" },
    { plate: "KDB 910F", desc: "Isuzu NQR (33-Seater) · Route 105" },
];

const DOCUMENT_SLOTS = [
    {
        key: "mpesaStatement",
        label: "Certified 6-Month M-Pesa & Bank Statement",
        hint: "PDF, JPG, or PNG · Max 5 MB",
        required: true,
    },
    {
        key: "incomeVerification",
        label: "Employer Payslip / Income Verification",
        hint: "Recent payslip or verified daily collection record",
        required: true,
    },
    {
        key: "guarantorConsent",
        label: "Guarantor #2 Signed Consent Form",
        hint: "Signed copy confirming guarantor commitment",
        required: true,
    },
    {
        key: "supportingDoc",
        label: "Logbook / Proforma Invoice",
        hint: "Optional — recommended for vehicle or asset loans",
        required: false,
    },
];

function formatBytes(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ApplyLoanPage() {
    const [productId, setProductId] = useState("development");
    const [amount, setAmount] = useState("250000");
    const [term, setTerm] = useState("24");
    const [vehicle, setVehicle] = useState("KDA 482B");
    const [purpose, setPurpose] = useState("PSV Engine Overhaul & Route 105 Compliance");
    const [guarantor1, setGuarantor1] = useState("UTM-01089 (David Ochieng)");
    const [guarantor2, setGuarantor2] = useState("UTM-01154 (Amina Hassan)");
    const [documents, setDocuments] = useState({});
    const [error, setError] = useState("");
    const [statusMessage, setStatusMessage] = useState(null);

    const selectedProduct =
        LOAN_PRODUCTS.find((p) => p.id === productId) || LOAN_PRODUCTS[0];
    const maxEligible = SAVINGS_BALANCE * selectedProduct.multiplier;
    const numericAmount = Number(amount) || 0;

    const handleFileChange = (slotKey, file) => {
        if (!file) return;
        setDocuments((prev) => ({ ...prev, [slotKey]: file }));
        setError("");
        setStatusMessage(null);
    };

    const handleRemoveFile = (slotKey) => {
        setDocuments((prev) => {
            const next = { ...prev };
            delete next[slotKey];
            return next;
        });
    };

    const handleSaveDraft = () => {
        setError("");
        setStatusMessage({
            type: "info",
            title: "Draft Saved",
            text: `Your ${selectedProduct.name} draft for KSh ${numericAmount.toLocaleString()} has been saved locally. You can finish uploading documents before submitting.`,
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setStatusMessage(null);

        if (numericAmount <= 0) {
            setError("Please enter a valid requested loan amount.");
            return;
        }
        if (numericAmount > maxEligible) {
            setError(
                `Requested amount exceeds your maximum limit of KSh ${maxEligible.toLocaleString()} for the ${selectedProduct.name}.`
            );
            return;
        }
        if (!purpose.trim()) {
            setError("Please state the purpose of this loan.");
            return;
        }
        if (!guarantor1.trim() || !guarantor2.trim()) {
            setError("Please provide both Guarantor 1 and Guarantor 2 member numbers.");
            return;
        }

        const missingRequired = DOCUMENT_SLOTS.filter(
            (slot) => slot.required && !documents[slot.key]
        );
        if (missingRequired.length > 0) {
            setError(
                `Please upload all required documents: ${missingRequired
                    .map((d) => d.label)
                    .join(", ")}.`
            );
            return;
        }

        setError("");
        setStatusMessage({
            type: "success",
            title: "Application Submitted (Preview)",
            text: `Reference APP-2026-0904 created for ${selectedProduct.name} — KSh ${numericAmount.toLocaleString()} over ${term} months with ${Object.keys(documents).length} uploaded document(s).`,
        });
    };

    return (
        <MemberLayout title="Apply for a Loan">
            <div className="space-y-5 max-w-4xl">
                {/* Breadcrumb & Intro */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            <Link to="/member" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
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
                            Complete all sections and attach the required supporting documents for SACCO review.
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

                {/* Status / Validation Alerts */}
                {error && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-[#93000B] dark:text-red-200">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#BF0715] dark:text-red-400" />
                        <span>{error}</span>
                    </div>
                )}

                {statusMessage && (
                    <div
                        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${statusMessage.type === "success"
                                ? "border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/40 text-[#00210A] dark:text-green-200"
                                : "border-sky-200 dark:border-sky-900/50 bg-sky-50 dark:bg-sky-950/40 text-[#001D32] dark:text-sky-200"
                            }`}
                    >
                        {statusMessage.type === "success" ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#006D30] dark:text-green-400" />
                        ) : (
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#006399] dark:text-sky-400" />
                        )}
                        <div>
                            <p className="font-semibold">{statusMessage.title}</p>
                            <p className="text-xs mt-0.5">{statusMessage.text}</p>
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Section 1: Select Loan Product */}
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white mb-3">
                            1. Select Loan Product
                        </h2>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    Loan Product <span className="text-[#BF0715]">*</span>
                                </label>
                                <select
                                    value={productId}
                                    onChange={(e) => {
                                        setProductId(e.target.value);
                                        setError("");
                                    }}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                >
                                    {LOAN_PRODUCTS.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 p-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                Based on your savings of{" "}
                                <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                    KSh {SAVINGS_BALANCE.toLocaleString()}
                                </strong>
                                , you may apply for up to{" "}
                                <strong className="tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                    KSh {maxEligible.toLocaleString()}
                                </strong>{" "}
                                ({selectedProduct.multiplier}× savings, {selectedProduct.rate}), subject to
                                guarantor coverage and SACCO review.
                            </div>
                        </div>
                    </section>

                    {/* Section 2: Amount, Purpose & Term */}
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white mb-3">
                            2. Amount, Purpose & Term
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    Requested Amount (KSh) <span className="text-[#BF0715]">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="1000"
                                    max={maxEligible}
                                    value={amount}
                                    onChange={(e) => {
                                        setAmount(e.target.value);
                                        setError("");
                                    }}
                                    placeholder="e.g. 250000"
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm tabular-nums text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    Repayment Term <span className="text-[#BF0715]">*</span>
                                </label>
                                <select
                                    value={term}
                                    onChange={(e) => setTerm(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                >
                                    {TERM_OPTIONS.filter((t) => t <= selectedProduct.maxTerm).map((t) => (
                                        <option key={t} value={String(t)}>
                                            {t} Months
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    Linked Vehicle (Optional)
                                </label>
                                <select
                                    value={vehicle}
                                    onChange={(e) => setVehicle(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                >
                                    <option value="">General / Not tied to one vehicle</option>
                                    {LINKED_VEHICLES.map((v) => (
                                        <option key={v.plate} value={v.plate}>
                                            {v.plate} — {v.desc}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    Loan Purpose <span className="text-[#BF0715]">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={purpose}
                                    onChange={(e) => {
                                        setPurpose(e.target.value);
                                        setError("");
                                    }}
                                    placeholder="Describe how the loan will be used"
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                />
                            </div>
                        </div>
                    </section>

                    {/* Section 3: Guarantors & Required Supporting Documents */}
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-5">
                        <div>
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white mb-1">
                                3. Guarantors & Supporting Documents
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Attach the documents reviewed by the SACCO credit office during appraisal.
                            </p>
                        </div>

                        {/* Guarantors */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    <Users className="w-3.5 h-3.5 text-[#1D5BB8]" />
                                    Guarantor 1 Member No. <span className="text-[#BF0715]">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={guarantor1}
                                    onChange={(e) => setGuarantor1(e.target.value)}
                                    placeholder="e.g. UTM-01089"
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                />
                            </div>

                            <div>
                                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                                    <Users className="w-3.5 h-3.5 text-[#1D5BB8]" />
                                    Guarantor 2 Member No. <span className="text-[#BF0715]">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={guarantor2}
                                    onChange={(e) => setGuarantor2(e.target.value)}
                                    placeholder="e.g. UTM-01154"
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                                />
                            </div>
                        </div>

                        {/* Required Document Uploads */}
                        <div className="space-y-3 pt-1">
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
                                                            <span className="font-normal text-slate-400">(Optional)</span>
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
                                                                handleFileChange(slot.key, e.target.files?.[0])
                                                            }
                                                        />
                                                    </label>
                                                    <span className="text-xs text-slate-400">No file chosen</span>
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
                                <strong>Product:</strong> {selectedProduct.name}
                            </p>
                            <p className="tabular-nums">
                                <strong>Amount:</strong> KSh {numericAmount.toLocaleString()} · {term} Months
                            </p>
                            <p>
                                <strong>Vehicle:</strong> {vehicle || "General (all / non-vehicle)"}
                            </p>
                            <p>
                                <strong>Documents Attached:</strong> {Object.keys(documents).length} of{" "}
                                {DOCUMENT_SLOTS.filter((s) => s.required).length} required (+ optional)
                            </p>
                            <p className="sm:col-span-2">
                                <strong>Guarantors:</strong> {guarantor1 || "—"}, {guarantor2 || "—"}
                            </p>
                        </div>

                        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={handleSaveDraft}
                                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                                <Save className="w-4 h-4" />
                                Save Draft
                            </button>
                            <button
                                type="submit"
                                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                            >
                                <Send className="w-4 h-4" />
                                Submit Application
                            </button>
                        </div>
                    </section>
                </form>
            </div>
        </MemberLayout>
    );
}