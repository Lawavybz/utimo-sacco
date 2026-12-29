import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowLeft,
    CheckCircle2,
    Printer,
    Receipt,
    Loader2,
    Search,
    ShieldCheck,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import FieldError from "../../components/alerts/FieldError";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

function formatKSh(value) {
    return `KSh ${Number(value || 0).toLocaleString("en-KE", {
        maximumFractionDigits: 2,
    })}`;
}

function getTodayEAT() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Nairobi",
    }).format(new Date());
}

function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatApiError(err, fallback) {
    const raw = err?.message || err?.detail;
    if (typeof raw === "string" && raw && raw !== "[object Object]") {
        return raw;
    }
    if (Array.isArray(raw) && raw.length > 0) {
        return raw
            .map((e) => e?.msg || e?.message || String(e))
            .join(" · ");
    }
    return fallback;
}

function printRepaymentReceipt(receipt) {
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Repayment Receipt ${receipt.receiptNo} — Utimo SACCO</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0F294A; padding: 32px; max-width: 640px; margin: 0 auto; }
    .header { border-bottom: 2px solid #0F294A; padding-bottom: 12px; margin-bottom: 20px; }
    .brand { font-size: 18px; font-weight: 700; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin: 4px 0 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    td { padding: 9px 6px; border-bottom: 1px solid #E2E8F0; font-size: 13px; }
    td.label { color: #475569; width: 45%; }
    td.val { font-weight: 600; text-align: right; }
    .amount td.val { color: #1D5BB8; font-size: 16px; }
    .bal td.val { color: #006D30; font-size: 15px; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748B; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <p class="brand">Utimo Matatu SACCO Ltd</p>
    <p class="sub">Official Loan Repayment Receipt · Finance &amp; Accounts</p>
  </div>
  <table>
    <tr><td class="label">Receipt Number</td><td class="val">${receipt.receiptNo}</td></tr>
    <tr><td class="label">Loan Reference</td><td class="val">${receipt.loanRef}</td></tr>
    <tr><td class="label">Member</td><td class="val">${receipt.member}</td></tr>
    <tr class="amount"><td class="label">Total Applied</td><td class="val">${formatKSh(receipt.amount)}</td></tr>
    <tr><td class="label">Principal Applied</td><td class="val">${formatKSh(receipt.principalApplied)}</td></tr>
    <tr><td class="label">Interest Applied</td><td class="val">${formatKSh(receipt.interestApplied)}</td></tr>
    <tr class="bal"><td class="label">Updated Loan Balance</td><td class="val">${formatKSh(receipt.newBalance)}</td></tr>
    <tr><td class="label">Payment Channel</td><td class="val">${receipt.channel}</td></tr>
    <tr><td class="label">External Reference</td><td class="val">${receipt.reference}</td></tr>
    <tr><td class="label">Repayment Date</td><td class="val">${receipt.repayDate}</td></tr>
  </table>
  <p class="footer">System-generated receipt · Immutable Ledger Record · Utimo SACCO</p>
</body>
</html>`;

    const win = window.open("", "_blank", "width=720,height=680");
    if (!win) {
        window.print();
        return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
        win.print();
    }, 250);
}

export default function FinanceRecordLoanRepaymentPage() {
    const toast = useToast();

    const [loans, setLoans] = useState([]);
    const [loadingLoans, setLoadingLoans] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [lookupInput, setLookupInput] = useState("");
    const [matches, setMatches] = useState([]);
    const [lookupError, setLookupError] = useState("");
    const [selectedLoan, setSelectedLoan] = useState(null);

    const [amount, setAmount] = useState("");
    const [repayDate, setRepayDate] = useState(getTodayEAT);
    const [channel, setChannel] = useState("M-Pesa Paybill");
    const [reference, setReference] = useState("");
    const [description, setDescription] = useState("");

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [posted, setPosted] = useState(null);

    const fetchLoans = useCallback(async () => {
        setLoadingLoans(true);
        setLoadError("");
        try {
            const res = await apiRequest("/api/finance/loans");
            const list = res?.items || [];
            setLoans(list);
            return list;
        } catch (err) {
            const msg = formatApiError(err, "Could not load active loans from server.");
            setLoadError(msg);
            return [];
        } finally {
            setLoadingLoans(false);
        }
    }, []);

    useEffect(() => {
        fetchLoans();
    }, [fetchLoans]);

    const applyLoanSelection = useCallback((loan) => {
        setSelectedLoan(loan);
        setLookupInput(loan.loan_number);
        setLookupError("");
        setSubmitError("");
        if (loan.scheduled_installment > 0) {
            setAmount(String(loan.scheduled_installment));
        } else if (loan.balance > 0) {
            setAmount(String(loan.balance));
        } else {
            setAmount("");
        }
    }, []);

    const handleLookup = useCallback(
        (rawQuery) => {
            const q = (rawQuery ?? "").trim().toUpperCase();
            setLookupError("");
            setSubmitError("");
            setMatches([]);

            if (!q) {
                const msg = "Enter a loan number (e.g. LN-2026-0001) or member number (e.g. UTM-01042).";
                setSelectedLoan(null);
                setLookupError(msg);
                toast.warning("Reference Required", msg);
                return;
            }

            const found = loans.filter(
                (l) =>
                    String(l.loan_number || "").toUpperCase() === q ||
                    String(l.member_number || "").toUpperCase() === q
            );

            if (found.length === 0) {
                const msg = `No active/repayable loan found for "${q}".`;
                setSelectedLoan(null);
                setLookupError(msg);
                toast.error("Loan Not Found", msg);
                return;
            }

            if (found.length === 1) {
                applyLoanSelection(found[0]);
            } else {
                setMatches(found);
                applyLoanSelection(found[0]);
            }
        },
        [loans, applyLoanSelection, toast]
    );

    const numericAmount = Math.max(0, Number(amount || 0));
    const interestPortion = Number(selectedLoan?.interest_portion || 0);
    const interestApplied = selectedLoan ? Math.min(numericAmount, interestPortion) : 0;
    const principalApplied = Math.max(0, numericAmount - interestApplied);
    const currentBalance = Number(selectedLoan?.balance || 0);
    const newBalance = Math.max(0, currentBalance - principalApplied);
    const scheduledInstallment = Number(selectedLoan?.scheduled_installment || 0);
    const isMismatch =
        Boolean(selectedLoan) &&
        scheduledInstallment > 0 &&
        numericAmount > 0 &&
        numericAmount !== scheduledInstallment;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");

        if (!selectedLoan) {
            const msg = "Look up a valid loan or member number first.";
            setSubmitError(msg);
            toast.warning("Loan Required", msg);
            return;
        }
        if (numericAmount <= 0) {
            const msg = "Enter a repayment amount greater than KSh 0.";
            setSubmitError(msg);
            toast.warning("Invalid Amount", msg);
            return;
        }
        if (reference.trim().length < 3) {
            const msg = "Enter a valid payment reference (minimum 3 characters).";
            setSubmitError(msg);
            toast.warning("Invalid Reference", msg);
            return;
        }

        setSubmitting(true);
        try {
            const res = await apiRequest("/api/finance/repayments", {
                method: "POST",
                body: JSON.stringify({
                    loan_id: selectedLoan.loan_id,
                    amount: numericAmount,
                    repayment_date: repayDate,
                    channel,
                    external_reference: reference.trim(),
                    description: description.trim() || undefined,
                }),
            });

            setPosted({
                receiptNo: res.receipt_no,
                loanRef: res.loan_number,
                member: res.member,
                amount: res.amount,
                principalApplied: res.principal_applied,
                interestApplied: res.interest_applied,
                newBalance: res.new_balance,
                reference: res.reference,
                channel: res.channel,
                repayDate: res.repayment_date,
            });
            toast.success(
                "Repayment Posted",
                `Receipt ${res.receipt_no} (${formatKSh(res.amount)}) applied to ${res.loan_number}.`
            );
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
            await fetchLoans();
        } catch (err) {
            const msg = formatApiError(
                err,
                "Failed to post loan repayment. Check reference and GL setup."
            );
            setSubmitError(msg);
            toast.error("Repayment Failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handlePostAnother = () => {
        setPosted(null);
        setSelectedLoan(null);
        setLookupInput("");
        setMatches([]);
        setAmount("");
        setReference("");
        setDescription("");
        setSubmitError("");
        setLookupError("");
        setRepayDate(getTodayEAT());
    };

    if (posted) {
        return (
            <FinanceLayout title="Loan Repayment Posted">
                <div className="mx-auto max-w-2xl space-y-4">
                    <AlertBanner
                        type="success"
                        title="Repayment Posted to Ledger"
                        message={`Receipt ${posted.receiptNo} (${formatKSh(posted.amount)}) has been allocated and updated on ${posted.loanRef}.`}
                    />

                    <div className="rounded-xl border border-emerald-200 bg-white p-8 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
                        <div className="flex flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                                <CheckCircle2 className="h-8 w-8" />
                            </div>
                            <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                                Loan Repayment Posted
                            </h2>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                Receipt{" "}
                                <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                    {posted.receiptNo}
                                </strong>{" "}
                                has updated loan {posted.loanRef}.
                            </p>
                        </div>

                        <dl className="mt-6 space-y-2 rounded-xl bg-[#F8FAFC] p-5 text-sm border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                                <dd className="font-semibold text-[#0F294A] text-right dark:text-white">
                                    {posted.member}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Total Applied</dt>
                                <dd className="font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                    {formatKSh(posted.amount)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">
                                    Principal / Interest
                                </dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {formatKSh(posted.principalApplied)} /{" "}
                                    {formatKSh(posted.interestApplied)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Channel</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {posted.channel}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Reference</dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {posted.reference}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Updated Balance</dt>
                                <dd className="font-bold text-[#006D30] tabular-nums dark:text-emerald-400">
                                    {formatKSh(posted.newBalance)}
                                </dd>
                            </div>
                        </dl>

                        <div className="mt-6 flex flex-wrap justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => printRepaymentReceipt(posted)}
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <Printer className="h-4 w-4" />
                                Print Receipt
                            </button>
                            <button
                                type="button"
                                onClick={handlePostAnother}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                            >
                                <Receipt className="h-4 w-4" />
                                Post Another
                            </button>
                        </div>
                    </div>
                </div>
            </FinanceLayout>
        );
    }

    return (
        <FinanceLayout title="Record Loan Repayment">
            <div className="mb-4 flex items-center justify-between gap-2">
                <Link
                    to="/finance"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Finance Dashboard
                </Link>
                <span className="rounded-full bg-[#E6F0FA] px-3 py-1 text-xs font-semibold text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                    {loadingLoans ? "Loading loans..." : `${loans.length} Repayable Loan${loans.length === 1 ? "" : "s"}`}
                </span>
            </div>

            {loadError && (
                <AlertBanner
                    type="error"
                    title="Failed to load loans"
                    message={loadError}
                    actionLabel="Retry"
                    onAction={fetchLoans}
                    className="mb-4"
                />
            )}

            {!loadingLoans && !loadError && loans.length === 0 && (
                <AlertBanner
                    type="info"
                    title="No Active Loans Found"
                    message="There are currently no approved, active, in-arrears, or defaulted loans ready for repayment."
                    className="mb-4"
                />
            )}

            <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 gap-6 lg:grid-cols-3"
            >
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 space-y-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-base font-semibold text-[#0F294A] pb-3 border-b border-slate-100 dark:border-slate-800 dark:text-white">
                        Loan &amp; Repayment Entry
                    </h2>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                            Loan Number or Member Number
                        </label>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="e.g. LN-2026-0001 or UTM-01042"
                                    value={lookupInput}
                                    onChange={(e) => {
                                        setLookupInput(e.target.value);
                                        if (
                                            selectedLoan &&
                                            e.target.value.trim().toUpperCase() !==
                                            selectedLoan.loan_number.toUpperCase()
                                        ) {
                                            setSelectedLoan(null);
                                        }
                                        setLookupError("");
                                        if (submitError) setSubmitError("");
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            handleLookup(lookupInput);
                                        }
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm font-medium uppercase tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>
                            <button
                                type="button"
                                disabled={loadingLoans}
                                onClick={() => handleLookup(lookupInput)}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer disabled:opacity-60"
                            >
                                Look Up
                            </button>
                        </div>
                        <FieldError message={lookupError} />
                        {selectedLoan && !lookupError && (
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {selectedLoan.loan_number} — {selectedLoan.member_name} ({selectedLoan.member_number}) ·{" "}
                                {selectedLoan.status}
                            </p>
                        )}
                        {matches.length > 1 && (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                                {matches.map((m) => (
                                    <button
                                        key={m.loan_id}
                                        type="button"
                                        onClick={() => applyLoanSelection(m)}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer border transition-colors ${selectedLoan?.loan_id === m.loan_id
                                                ? "border-[#1D5BB8] bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-950/60 dark:text-blue-300"
                                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                            }`}
                                    >
                                        {m.loan_number} ({formatKSh(m.balance)})
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="rounded-lg bg-[#F8FAFC] p-4 border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Current Loan Balance
                            </p>
                            <p className="mt-1 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                {selectedLoan ? formatKSh(currentBalance) : "—"}
                            </p>
                        </div>
                        <div className="rounded-lg bg-[#F8FAFC] p-4 border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Scheduled Installment
                                {selectedLoan ? ` (#${selectedLoan.installment_no})` : ""}
                            </p>
                            <p className="mt-1 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                {selectedLoan ? formatKSh(scheduledInstallment) : "—"}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Repayment Amount (KSh)
                            </label>
                            <input
                                type="number"
                                min="1"
                                step="0.01"
                                required
                                placeholder="e.g. 14500"
                                value={amount}
                                onChange={(e) => {
                                    setAmount(e.target.value);
                                    if (submitError) setSubmitError("");
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Repayment Date
                            </label>
                            <input
                                type="date"
                                required
                                value={repayDate}
                                onChange={(e) => setRepayDate(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Channel
                            </label>
                            <select
                                value={channel}
                                onChange={(e) => {
                                    setChannel(e.target.value);
                                    if (submitError) setSubmitError("");
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option value="M-Pesa Paybill">M-Pesa Paybill</option>
                                <option value="Bank Transfer">Bank Transfer</option>
                                <option value="Co-op Collections">Co-op Collections</option>
                                <option value="Cash Drawer (HQ)">Cash Drawer (HQ)</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Payment Reference
                            </label>
                            <input
                                type="text"
                                required
                                placeholder="e.g. MP-20261229-9012"
                                value={reference}
                                onChange={(e) => {
                                    setReference(e.target.value);
                                    if (submitError) setSubmitError("");
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                Must be a unique payment reference
                            </p>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                            Notes (Optional)
                        </label>
                        <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Optional teller notes or batch reference..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    {isMismatch && (
                        <AlertBanner
                            type="warning"
                            title="Installment Amount Difference"
                            message={`Entered amount differs from the scheduled installment (${formatKSh(scheduledInstallment)}). Interest is allocated first and the balance goes to principal.`}
                        />
                    )}

                    {submitError && (
                        <AlertBanner
                            type="error"
                            title="Could not post repayment"
                            message={submitError}
                            dismissible
                            onDismiss={() => setSubmitError("")}
                        />
                    )}
                </section>

                {/* Right Allocation Preview */}
                <div className="space-y-4">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="pb-3 border-b border-slate-100 text-sm font-semibold text-[#0F294A] dark:border-slate-800 dark:text-white">
                            Payment Allocation Preview
                        </h3>
                        <dl className="mt-3 space-y-2.5 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Principal</dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    {formatKSh(principalApplied)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Interest</dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    {formatKSh(interestApplied)}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Fees</dt>
                                <dd className="font-medium tabular-nums text-slate-700 dark:text-slate-300">
                                    KSh 0
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Penalties</dt>
                                <dd className="font-medium tabular-nums text-slate-700 dark:text-slate-300">
                                    KSh 0
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                                <dt className="font-semibold text-[#0F294A] dark:text-white">
                                    Total Applied
                                </dt>
                                <dd className="font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                    {formatKSh(numericAmount)}
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="pb-3 border-b border-slate-100 text-sm font-semibold text-[#0F294A] dark:border-slate-800 dark:text-white">
                            Resulting Balance &amp; Schedule Impact
                        </h3>
                        <dl className="mt-3 space-y-2.5 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">
                                    New Loan Balance
                                </dt>
                                <dd className="font-bold tabular-nums text-[#006D30] dark:text-emerald-400">
                                    {selectedLoan ? formatKSh(newBalance) : "—"}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">
                                    Schedule Update
                                </dt>
                                <dd className="font-semibold text-[#0F294A] dark:text-white">
                                    {!selectedLoan
                                        ? "—"
                                        : scheduledInstallment > 0 &&
                                            numericAmount >= scheduledInstallment
                                            ? `Installment #${selectedLoan.installment_no} Paid`
                                            : `Partial (#${selectedLoan.installment_no})`}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">
                                    Next Due Date
                                </dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {selectedLoan
                                        ? formatDate(selectedLoan.next_due_date)
                                        : "—"}
                                </dd>
                            </div>
                        </dl>
                        <button
                            type="submit"
                            disabled={submitting || !selectedLoan}
                            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            {submitting ? "Posting..." : "Confirm & Post Repayment"}
                        </button>
                    </section>
                </div>
            </form>
        </FinanceLayout>
    );
}