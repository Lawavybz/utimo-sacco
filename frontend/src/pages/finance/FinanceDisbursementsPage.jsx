import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Banknote,
    CheckCircle2,
    Clock,
    Loader2,
    Printer,
    RefreshCw,
    Search,
    Send,
    X,
    Info,
    Calendar,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const METHOD_OPTIONS = [
    { value: "CHEQUE", label: "Cheque" },
    { value: "BANK_TRANSFER", label: "Bank Transfer" },
    { value: "MPESA", label: "M-Pesa B2C / Paybill" },
    { value: "OTHER", label: "Other" },
];

const METHOD_BADGE = {
    CHEQUE: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-950/60 dark:text-blue-300",
    BANK_TRANSFER: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
    MPESA: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/60 dark:text-emerald-300",
    OTHER: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

function formatKsh(val) {
    const num = Number(val || 0);
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

export default function FinanceDisbursementsPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [summary, setSummary] = useState({
        pending_count: 0,
        pending_amount: 0,
        disbursed_count: 0,
        disbursed_amount: 0,
    });
    const [pendingLoans, setPendingLoans] = useState([]);
    const [disbursements, setDisbursements] = useState([]);

    const [selectedLoan, setSelectedLoan] = useState(null);
    const [method, setMethod] = useState("CHEQUE");
    const [reference, setReference] = useState("");
    const [disbursedAt, setDisbursedAt] = useState(todayIso());
    const [firstDueDate, setFirstDueDate] = useState("");
    const [description, setDescription] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const [receipt, setReceipt] = useState(null);

    const loadData = useCallback(async (query = "") => {
        setLoading(true);
        setError("");
        try {
            const qs = query.trim()
                ? `?search=${encodeURIComponent(query.trim())}`
                : "";
            const data = await apiRequest(`/api/finance/disbursements/pending${qs}`);
            setSummary(
                data?.summary || {
                    pending_count: 0,
                    pending_amount: 0,
                    disbursed_count: 0,
                    disbursed_amount: 0,
                }
            );
            setPendingLoans(Array.isArray(data?.pending_loans) ? data.pending_loans : []);
            setDisbursements(Array.isArray(data?.disbursements) ? data.disbursements : []);
        } catch (err) {
            setError(err?.message || "Could not load loan disbursements.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData("");
    }, [loadData]);

    const openDisburseModal = (loan) => {
        setSelectedLoan(loan);
        setMethod("CHEQUE");
        setReference("");
        setDisbursedAt(todayIso());
        setFirstDueDate(loan.default_first_due_date || todayIso());
        setDescription("");
    };

    const closeModal = () => {
        if (submitting) return;
        setSelectedLoan(null);
    };

    const handleDisburse = async (e) => {
        e.preventDefault();
        if (!selectedLoan) return;
        const refTrimmed = reference.trim();
        if (!refTrimmed) {
            toast.error("Missing Reference", "Enter a cheque, bank transfer, or M-Pesa reference.");
            return;
        }
        setSubmitting(true);
        try {
            const res = await apiRequest("/api/finance/disbursements", {
                method: "POST",
                body: JSON.stringify({
                    loan_id: selectedLoan.loan_id,
                    disbursement_method: method,
                    reference: refTrimmed,
                    disbursed_at: disbursedAt || undefined,
                    first_due_date: firstDueDate || undefined,
                    description: description.trim() || undefined,
                }),
            });
            setReceipt(res);
            setSelectedLoan(null);
            toast.success(
                "Loan Disbursed",
                `${res.loan_number} is now ACTIVE with ${res.installments_created} scheduled installments.`
            );
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
            loadData(search);
        } catch (err) {
            toast.error("Disbursement Failed", err?.message || "Could not disburse loan.");
        } finally {
            setSubmitting(false);
        }
    };

    const filteredPending = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return pendingLoans;
        return pendingLoans.filter(
            (l) =>
                l.loan_number?.toLowerCase().includes(q) ||
                l.member_name?.toLowerCase().includes(q) ||
                l.member_number?.toLowerCase().includes(q) ||
                l.product_name?.toLowerCase().includes(q) ||
                l.application_number?.toLowerCase().includes(q)
        );
    }, [pendingLoans, search]);

    const filteredHistory = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return disbursements;
        return disbursements.filter(
            (d) =>
                d.loan_number?.toLowerCase().includes(q) ||
                d.transaction_number?.toLowerCase().includes(q) ||
                d.reference?.toLowerCase().includes(q) ||
                d.member_name?.toLowerCase().includes(q) ||
                d.member_number?.toLowerCase().includes(q)
        );
    }, [disbursements, search]);

    if (receipt) {
        return (
            <FinanceLayout title="Loan Disbursed">
                <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-8 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
                    <div className="flex flex-col items-center text-center">
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                            <CheckCircle2 className="h-8 w-8" />
                        </div>
                        <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                            Loan Disbursed &amp; Schedule Activated
                        </h2>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            Transaction{" "}
                            <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                {receipt.transaction_number}
                            </strong>{" "}
                            · Journal{" "}
                            <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                {receipt.journal_number}
                            </strong>
                        </p>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F4F6F9] p-4 text-sm sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-800/60">
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Loan Number</p>
                            <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                {receipt.loan_number}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Member</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                {receipt.member_name} ({receipt.member_number})
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Amount Disbursed</p>
                            <p className="font-bold tabular-nums text-[#006D30] dark:text-emerald-300">
                                {formatKsh(receipt.amount)}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Method &amp; Reference</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                {receipt.disbursement_method_label} · {receipt.reference}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Installments Generated</p>
                            <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                {receipt.installments_created} ({receipt.repayment_frequency})
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">First Due Date</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                {formatDate(receipt.first_due_date)}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Total Interest</p>
                            <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                {formatKsh(receipt.total_interest)}
                            </p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Total Repayable</p>
                            <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                {formatKsh(receipt.total_repayable)}
                            </p>
                        </div>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3 print:hidden">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                            <Printer className="h-4 w-4" />
                            Print Receipt
                        </button>
                        <button
                            type="button"
                            onClick={() => setReceipt(null)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D5BB8] cursor-pointer"
                        >
                            Back to Disbursements
                        </button>
                    </div>
                </div>
            </FinanceLayout>
        );
    }

    return (
        <FinanceLayout title="Loan Disbursements">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Transactions &gt; Loan Disbursements
                        </p>
                        <h1 className="text-xl font-bold text-[#0F294A] dark:text-white">
                            Disburse Approved Loans
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Pay out committee-approved loans externally via cheque, bank transfer, or M-Pesa and automatically generate repayment schedules.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => loadData(search)}
                        disabled={loading}
                        className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                </div>

                {/* KPI Summary Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Pending Payouts
                            </p>
                            <Clock className="h-4 w-4 text-amber-500" />
                        </div>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {summary.pending_count}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Committee-approved loans awaiting payout
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Pending Value
                            </p>
                            <Banknote className="h-4 w-4 text-[#1D5BB8]" />
                        </div>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {formatKsh(summary.pending_amount)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Total approved principal to disburse
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Disbursed Loans
                            </p>
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        </div>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {summary.disbursed_count}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Completed payouts on record
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Total Disbursed
                            </p>
                            <Send className="h-4 w-4 text-emerald-600" />
                        </div>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                            {formatKsh(summary.disbursed_amount)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Posted to Loans Receivable ledger
                        </p>
                    </div>
                </div>

                {/* Search Bar */}
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="relative max-w-md">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search loan ref, member name, number, or cheque ref..."
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D5BB8] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                    </div>
                </div>

                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                        {error}
                    </div>
                )}

                {/* Pending Queue */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Approved Loans Awaiting Disbursement ({filteredPending.length})
                        </h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            DR Loans Receivable · CR Bank / M-Pesa / Cash
                        </span>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading disbursement queue...
                        </div>
                    ) : filteredPending.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            No approved loans are currently waiting for disbursement.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#F4F6F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-4 py-3">Loan Ref</th>
                                        <th className="px-4 py-3">Member</th>
                                        <th className="px-4 py-3">Product</th>
                                        <th className="px-4 py-3 text-right">Principal</th>
                                        <th className="px-4 py-3">Terms</th>
                                        <th className="px-4 py-3">Est. Installment</th>
                                        <th className="px-4 py-3">Approved</th>
                                        <th className="px-4 py-3 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredPending.map((loan) => (
                                        <tr
                                            key={loan.loan_id}
                                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                        >
                                            <td className="px-4 py-3">
                                                <p className="font-semibold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                                    {loan.loan_number}
                                                </p>
                                                <p className="text-[11px] text-slate-400">
                                                    {loan.application_number}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {loan.member_name}
                                                </p>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    {loan.member_number} · {loan.phone_e164}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                {loan.product_name}
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKsh(loan.principal_approved)}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                                                <p>{loan.term_months} mo · {loan.repayment_frequency}</p>
                                                <p>{loan.annual_interest_rate}% p.a. ({loan.interest_method})</p>
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {formatKsh(loan.estimated_installment_amount)}
                                                </p>
                                                <p className="text-slate-400">
                                                    × {loan.installment_count_preview} installments
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                                                {formatDate(loan.approved_at)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => openDisburseModal(loan)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D5BB8] cursor-pointer"
                                                >
                                                    <Banknote className="h-3.5 w-3.5" />
                                                    Disburse
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* Completed Disbursements History */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Disbursement History ({filteredHistory.length})
                        </h2>
                    </div>

                    {loading ? (
                        <div className="py-8 text-center text-sm text-slate-500">Loading history...</div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                            No loans have been disbursed yet.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-[#F4F6F9] text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-4 py-3">Tx / Loan Ref</th>
                                        <th className="px-4 py-3">Member</th>
                                        <th className="px-4 py-3 text-right">Amount</th>
                                        <th className="px-4 py-3">Method &amp; Ref</th>
                                        <th className="px-4 py-3">Installments</th>
                                        <th className="px-4 py-3">First Due</th>
                                        <th className="px-4 py-3">Disbursed By</th>
                                        <th className="px-4 py-3">Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredHistory.map((d) => (
                                        <tr
                                            key={d.loan_disbursement_id}
                                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                        >
                                            <td className="px-4 py-3">
                                                <p className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {d.transaction_number}
                                                </p>
                                                <p className="text-[11px] text-[#1D5BB8] dark:text-blue-400">
                                                    {d.loan_number}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {d.member_name}
                                                </p>
                                                <p className="text-[11px] text-slate-500">
                                                    {d.member_number}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKsh(d.amount)}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                                        METHOD_BADGE[d.disbursement_method] || METHOD_BADGE.OTHER
                                                    }`}
                                                >
                                                    {d.disbursement_method_label}
                                                </span>
                                                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                                                    {d.reference}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                                                {d.installments_count} ({d.repayment_frequency})
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                                                {formatDate(d.first_due_date)}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                                                {d.recorded_by_name}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-500">
                                                {formatDate(d.disbursed_at)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            {/* Disburse Confirmation Modal */}
            {selectedLoan && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                            <div>
                                <h3 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    Disburse Loan {selectedLoan.loan_number}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {selectedLoan.member_name} ({selectedLoan.member_number}) ·{" "}
                                    {selectedLoan.product_name}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeModal}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <form onSubmit={handleDisburse} className="space-y-4 px-6 py-5">
                            <div className="rounded-xl border border-blue-100 bg-[#E6F0FA]/60 p-3 text-xs text-[#0F294A] dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
                                <div className="flex items-start gap-2">
                                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8]" />
                                    <div>
                                        <p className="font-semibold">
                                            Approved Principal: {formatKsh(selectedLoan.principal_approved)}
                                        </p>
                                        <p className="mt-0.5 opacity-90">
                                            Paid out externally (not deposited to member SACCO savings).
                                            Posting will create a balanced GL entry and generate{" "}
                                            <strong>{selectedLoan.installment_count_preview}</strong>{" "}
                                            {selectedLoan.repayment_frequency.toLowerCase()} installments
                                            (~{formatKsh(selectedLoan.estimated_installment_amount)} each).
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        Disbursement Method
                                    </label>
                                    <select
                                        value={method}
                                        onChange={(e) => setMethod(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                    >
                                        {METHOD_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        Cheque / Transfer / M-Pesa Ref
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={reference}
                                        onChange={(e) => setReference(e.target.value)}
                                        placeholder={
                                            method === "CHEQUE"
                                                ? "e.g. CHQ-004821"
                                                : method === "MPESA"
                                                ? "e.g. UKL9823ABC"
                                                : "e.g. EFT-20261230-01"
                                        }
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        <Calendar className="h-3.5 w-3.5" />
                                        Disbursement Date
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={disbursedAt}
                                        onChange={(e) => setDisbursedAt(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        <Calendar className="h-3.5 w-3.5" />
                                        First Installment Due Date
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={firstDueDate}
                                        onChange={(e) => setFirstDueDate(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                                    Narration / Notes (optional)
                                </label>
                                <textarea
                                    rows={2}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="e.g. Cheque collected at HQ by member"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                                <button
                                    type="button"
                                    onClick={closeModal}
                                    disabled={submitting}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="inline-flex items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D5BB8] disabled:opacity-60 cursor-pointer"
                                >
                                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                    {submitting ? "Disbursing..." : "Confirm & Disburse"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </FinanceLayout>
    );
}
