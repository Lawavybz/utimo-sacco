import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Calendar,
    CheckCircle2,
    FileText,
    HelpCircle,
    Info,
    Loader2,
    Printer,
    RefreshCw,
    Wallet,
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

function formatLabel(value) {
    if (!value) return "—";
    return value
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInstallmentBadge(status) {
    switch (status) {
        case "PAID":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "PARTIALLY_PAID":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "OVERDUE":
            return "bg-red-100 text-[#93000B] dark:bg-red-950/60 dark:text-red-300";
        case "WAIVED":
            return "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300";
        case "SCHEDULED":
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

function getLoanStatusBadge(status) {
    switch (status) {
        case "ACTIVE":
        case "DISBURSED":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "CLOSED":
        case "PAID_OFF":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        case "OVERDUE":
        case "DEFAULTED":
        case "IN_ARREARS":
            return "bg-red-100 text-[#93000B] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
    }
}

export default function MemberActiveLoansPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [loans, setLoans] = useState([]);
    const [selectedLoanId, setSelectedLoanId] = useState(null);

    const fetchActiveLoans = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/loans/me/active");
            const items = Array.isArray(data?.items) ? data.items : [];
            setLoans(items);
            if (items.length > 0) {
                setSelectedLoanId((prev) =>
                    items.some((l) => l.loan_id === prev) ? prev : items[0].loan_id
                );
            } else {
                setSelectedLoanId(null);
            }
        } catch (err) {
            const msg = err?.message || "Failed to load active loans.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchActiveLoans();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loan = useMemo(
        () => loans.find((l) => l.loan_id === selectedLoanId) || loans[0] || null,
        [loans, selectedLoanId]
    );

    const principalApproved = Number(loan?.principal_approved) || 0;
    const principalRepaid = Number(loan?.principal_repaid) || 0;
    const interestRepaid = Number(loan?.interest_repaid) || 0;
    const feesRepaid = Number(loan?.fees_repaid) || 0;
    const outstandingPrincipal = Number(loan?.outstanding_principal) || 0;
    const progressPct =
        principalApproved > 0
            ? Math.min(100, (principalRepaid / principalApproved) * 100)
            : 0;

    const installments = Array.isArray(loan?.installments) ? loan.installments : [];
    const counts = loan?.installment_counts || {};
    const nextDue = installments.find((inst) =>
        ["OVERDUE", "PARTIALLY_PAID", "SCHEDULED"].includes(inst.status)
    );
    const totalPaidInstallments = Number(counts.PAID || 0) + Number(counts.WAIVED || 0);

    return (
        <MemberLayout title="Active Loans">
            <div className="space-y-5 max-w-5xl">
                {/* Breadcrumb */}
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                            Active Loans
                        </span>
                    </p>
                    <button
                        type="button"
                        onClick={fetchActiveLoans}
                        disabled={loading}
                        className="print:hidden inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                </div>

                {error && (
                    <AlertBanner
                        type="error"
                        title="Could not load loans"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {loading ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1D5BB8]" />
                        <p className="text-sm">Loading your loan facilities…</p>
                    </div>
                ) : !loan ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                        <Wallet className="w-8 h-8 mx-auto text-slate-400" />
                        <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                            No active loan facilities
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                            You currently have no active or disbursed loans. Check your submitted applications or apply for a new loan.
                        </p>
                        <div className="flex flex-wrap justify-center gap-2 pt-1">
                            <Link
                                to="/member/loans/applications"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                                My Applications
                            </Link>
                            <Link
                                to="/member/loans/apply"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2 text-xs font-semibold text-white"
                            >
                                Apply for a Loan
                            </Link>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Multi-loan Selector */}
                        {loans.length > 1 && (
                            <div className="flex flex-wrap gap-2 print:hidden">
                                {loans.map((item) => {
                                    const active = item.loan_id === loan.loan_id;
                                    return (
                                        <button
                                            key={item.loan_id}
                                            type="button"
                                            onClick={() => setSelectedLoanId(item.loan_id)}
                                            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                                                active
                                                    ? "border-[#1D5BB8] bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-200"
                                                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300"
                                            }`}
                                        >
                                            {item.loan_number} · {item.product_name}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Facility Header Card */}
                        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                            {loan.loan_number}
                                        </span>
                                        {loan.application_number && (
                                            <span className="text-[11px] tabular-nums text-slate-400">
                                                Ref {loan.application_number}
                                            </span>
                                        )}
                                        <span
                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getLoanStatusBadge(
                                                loan.status
                                            )}`}
                                        >
                                            {formatLabel(loan.status)}
                                        </span>
                                    </div>
                                    <h2 className="text-xl font-bold text-[#0F294A] dark:text-white mt-1">
                                        {loan.product_name}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        Approved {formatDate(loan.approved_at)} · First due{" "}
                                        {formatDate(loan.first_due_date)}
                                    </p>
                                </div>

                                <div className="flex flex-wrap gap-2 print:hidden">
                                    <Link
                                        to="/member/statements"
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                                    >
                                        <FileText className="w-3.5 h-3.5" />
                                        Loan Statement
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                                    >
                                        <Printer className="w-3.5 h-3.5" />
                                        Print Schedule
                                    </button>
                                </div>
                            </div>

                            {/* KPI Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                        <span>Outstanding Principal</span>
                                        <Wallet className="w-3.5 h-3.5 text-[#1D5BB8]" />
                                    </div>
                                    <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {formatKSh(outstandingPrincipal)}
                                    </p>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                        <span>Next Installment Due</span>
                                        <Calendar className="w-3.5 h-3.5 text-[#9B4500] dark:text-amber-400" />
                                    </div>
                                    <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {nextDue ? formatKSh(nextDue.total_due) : "None"}
                                    </p>
                                    <p
                                        className={`text-[11px] font-semibold mt-0.5 ${
                                            nextDue?.status === "OVERDUE"
                                                ? "text-[#BF0715] dark:text-red-400"
                                                : "text-[#9B4500] dark:text-amber-400"
                                        }`}
                                    >
                                        {nextDue
                                            ? `${formatLabel(nextDue.status)} · ${formatDate(
                                                  nextDue.due_date
                                              )}`
                                            : "All scheduled installments settled"}
                                    </p>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Approved Principal
                                    </p>
                                    <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {formatKSh(principalApproved)}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {loan.term_months} Months · {loan.annual_interest_rate}% p.a.{" "}
                                        {formatLabel(loan.interest_method)}
                                    </p>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                        <span>Principal Repaid</span>
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[#006D30] dark:text-green-400" />
                                    </div>
                                    <p className="mt-1.5 text-xl font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                        {formatKSh(principalRepaid)}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {totalPaidInstallments} of {installments.length} installments
                                        settled
                                    </p>
                                </div>
                            </div>

                            {/* Repayment Progress Bar */}
                            <div>
                                <div className="flex items-center justify-between text-xs mb-1.5">
                                    <span className="font-medium text-slate-600 dark:text-slate-300">
                                        Principal Repayment Progress
                                    </span>
                                    <span className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {progressPct.toFixed(1)}% repaid
                                    </span>
                                </div>
                                <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-[#1D5BB8] transition-all"
                                        style={{ width: `${progressPct}%` }}
                                    />
                                </div>
                            </div>

                            {/* Installment Status Counts */}
                            <div className="flex flex-wrap gap-2">
                                {[
                                    "PAID",
                                    "PARTIALLY_PAID",
                                    "SCHEDULED",
                                    "OVERDUE",
                                    "WAIVED",
                                ].map((key) => (
                                    <span
                                        key={key}
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums ${getInstallmentBadge(
                                            key
                                        )}`}
                                    >
                                        {formatLabel(key)}: {Number(counts[key] || 0)}
                                    </span>
                                ))}
                            </div>

                            {/* Read-only Notice */}
                            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 px-3.5 py-3 text-xs text-slate-600 dark:text-slate-300">
                                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1D5BB8] dark:text-blue-400" />
                                <div className="space-y-1">
                                    <p>
                                        Balances are calculated from posted SACCO repayment allocations. This portal is read-only and does not process payments or alter loan terms.
                                    </p>
                                    <Link
                                        to="/member/help"
                                        className="inline-flex items-center gap-1 font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline print:hidden"
                                    >
                                        <HelpCircle className="w-3.5 h-3.5" />
                                        Repayment questions? Contact SACCO Office
                                    </Link>
                                </div>
                            </div>
                        </section>

                        {/* Schedule & Posted Allocation Totals */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                                    <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                        Repayment Schedule
                                    </h3>
                                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                        {installments.length} installment(s)
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[600px] text-left text-xs">
                                        <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                            <tr>
                                                <th className="px-4 py-3 font-semibold">#</th>
                                                <th className="px-4 py-3 font-semibold">Due Date</th>
                                                <th className="px-4 py-3 font-semibold text-right">
                                                    Principal
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-right">
                                                    Interest
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-right">
                                                    Fees
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-right">
                                                    Total Due
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-center">
                                                    Status
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {installments.length === 0 ? (
                                                <tr>
                                                    <td
                                                        colSpan={7}
                                                        className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                                                    >
                                                        No repayment schedule generated yet.
                                                    </td>
                                                </tr>
                                            ) : (
                                                installments.map((row) => (
                                                    <tr
                                                        key={row.loan_installment_id}
                                                        className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                                    >
                                                        <td className="px-4 py-3 font-medium tabular-nums text-slate-600 dark:text-slate-300">
                                                            {row.installment_number}
                                                        </td>
                                                        <td className="px-4 py-3 font-medium text-[#0F294A] dark:text-white whitespace-nowrap">
                                                            {formatDate(row.due_date)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                            {formatKSh(row.principal_due)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                            {formatKSh(row.interest_due)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                            {formatKSh(row.fees_due)}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                            {formatKSh(row.total_due)}
                                                        </td>
                                                        <td className="px-4 py-3 text-center">
                                                            <span
                                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getInstallmentBadge(
                                                                    row.status
                                                                )}`}
                                                            >
                                                                {formatLabel(row.status)}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                                <div>
                                    <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                        Posted Repayment Totals
                                    </h3>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        Verified totals allocated to this facility
                                    </p>
                                </div>

                                <div className="space-y-3 text-xs">
                                    <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                                        <span className="text-slate-600 dark:text-slate-300">
                                            Principal Repaid
                                        </span>
                                        <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {formatKSh(principalRepaid)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                                        <span className="text-slate-600 dark:text-slate-300">
                                            Interest Repaid
                                        </span>
                                        <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {formatKSh(interestRepaid)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                                        <span className="text-slate-600 dark:text-slate-300">
                                            Fees Repaid
                                        </span>
                                        <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {formatKSh(feesRepaid)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between pt-1">
                                        <span className="font-semibold text-[#0F294A] dark:text-white">
                                            Total Paid
                                        </span>
                                        <span className="text-sm font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                            {formatKSh(
                                                principalRepaid + interestRepaid + feesRepaid
                                            )}
                                        </span>
                                    </div>
                                </div>

                                <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-800/50 p-3 text-[11px] text-slate-600 dark:text-slate-300">
                                    For individual posted repayment receipts and M-Pesa references, open your{" "}
                                    <Link
                                        to="/member/statements"
                                        className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                    >
                                        Statements
                                    </Link>{" "}
                                    page.
                                </div>
                            </section>
                        </div>
                    </>
                )}
            </div>
        </MemberLayout>
    );
}