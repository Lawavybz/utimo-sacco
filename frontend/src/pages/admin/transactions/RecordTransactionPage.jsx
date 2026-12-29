import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowRightLeft,
    CheckCircle2,
    Loader2,
    Printer,
    Receipt,
    Search,
    ShieldCheck,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";
import { useToast } from "../../../context/ToastContext";

function formatKSh(value) {
    return `KSh ${Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function getTodayEAT() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Nairobi",
    }).format(new Date());
}

function formatApiError(err, fallback) {
    const raw = err?.message || err?.detail;
    if (typeof raw === "string" && raw && raw !== "[object Object]") return raw;
    if (Array.isArray(raw) && raw.length > 0) {
        return raw.map((e) => e?.msg || e?.message || String(e)).join(" · ");
    }
    return fallback;
}

function printReceipt(receipt) {
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${receipt.receiptNo} — Utimo SACCO</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0F294A; padding: 32px; max-width: 640px; margin: 0 auto; }
    .header { border-bottom: 2px solid #0F294A; padding-bottom: 12px; margin-bottom: 20px; }
    .brand { font-size: 18px; font-weight: 700; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin: 4px 0 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    td { padding: 9px 6px; border-bottom: 1px solid #E2E8F0; font-size: 13px; }
    td.label { color: #475569; width: 42%; }
    td.val { font-weight: 600; text-align: right; }
    .amount td.val { color: #1D5BB8; font-size: 16px; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748B; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <p class="brand">Utimo Matatu SACCO Ltd</p>
    <p class="sub">Official Transaction Receipt · Admin Console</p>
  </div>
  <table>
    <tr><td class="label">Receipt / Ref Number</td><td class="val">${receipt.receiptNo}</td></tr>
    <tr><td class="label">Transaction Type</td><td class="val">${receipt.typeLabel}</td></tr>
    <tr><td class="label">Member</td><td class="val">${receipt.memberLabel}</td></tr>
    <tr><td class="label">Account / Loan</td><td class="val">${receipt.targetLabel}</td></tr>
    <tr class="amount"><td class="label">Amount</td><td class="val">${formatKSh(receipt.amount)}</td></tr>
    <tr><td class="label">Payment Channel</td><td class="val">${receipt.channel}</td></tr>
    <tr><td class="label">External Reference</td><td class="val">${receipt.reference}</td></tr>
    <tr><td class="label">Transaction Date</td><td class="val">${receipt.txDate}</td></tr>
    <tr><td class="label">Status</td><td class="val">${receipt.status}</td></tr>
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
    setTimeout(() => win.print(), 250);
}

const TX_TYPE_OPTIONS = [
    { value: "savings", label: "Savings Contribution" },
    { value: "shares", label: "Share Capital Purchase" },
    { value: "repayment", label: "Loan Repayment" },
    { value: "withdrawal", label: "Savings Withdrawal" },
];

export default function RecordTransactionPage() {
    const toast = useToast();

    const [txMode, setTxMode] = useState("savings");
    const [memberNumberInput, setMemberNumberInput] = useState("");
    const [member, setMember] = useState(null);
    const [lookingUp, setLookingUp] = useState(false);
    const [lookupError, setLookupError] = useState("");

    const [loans, setLoans] = useState([]);
    const [loadingLoans, setLoadingLoans] = useState(false);
    const [selectedLoanId, setSelectedLoanId] = useState("");

    const [amount, setAmount] = useState("");
    const [txDate, setTxDate] = useState(getTodayEAT);
    const [channel, setChannel] = useState("M-Pesa Paybill");
    const [reference, setReference] = useState("");
    const [notes, setNotes] = useState("");

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [receipt, setReceipt] = useState(null);

    const isLoanMode = txMode === "repayment";

    useEffect(() => {
        if (!isLoanMode || loans.length > 0) return;
        let cancelled = false;
        setLoadingLoans(true);
        apiRequest("/api/finance/loans")
            .then((res) => {
                if (!cancelled) setLoans(res?.items || []);
            })
            .catch((err) => {
                if (!cancelled) {
                    toast.error(
                        "Failed to Load Loans",
                        formatApiError(err, "Could not load active loans.")
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setLoadingLoans(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isLoanMode, loans.length, toast]);

    const selectedLoan = useMemo(
        () => loans.find((l) => String(l.loan_id) === String(selectedLoanId)) || null,
        [loans, selectedLoanId]
    );

    const lookupMember = useCallback(
        async (rawNumber, { silentToast = false } = {}) => {
            const query = (rawNumber ?? "").trim().toUpperCase();
            setLookupError("");
            setSubmitError("");
            if (!query) {
                const msg = "Enter a member number (e.g. UTM-01042).";
                setMember(null);
                setLookupError(msg);
                if (!silentToast) toast.warning("Member Number Required", msg);
                return;
            }
            setLookingUp(true);
            try {
                const res = await apiRequest(
                    `/api/finance/members?search=${encodeURIComponent(query)}`
                );
                const list = res?.items || [];
                const exact = list.find(
                    (m) => String(m.member_number || "").toUpperCase() === query
                );
                if (!exact) {
                    const msg = `No member found with number "${query}".`;
                    setMember(null);
                    setLookupError(msg);
                    if (!silentToast) toast.error("Member Not Found", msg);
                    return;
                }
                setMember(exact);
                setMemberNumberInput(exact.member_number);
            } catch (err) {
                const msg = formatApiError(err, "Could not look up member.");
                setMember(null);
                setLookupError(msg);
                if (!silentToast) toast.error("Member Lookup Failed", msg);
            } finally {
                setLookingUp(false);
            }
        },
        [toast]
    );

    const numericAmount = Number(amount || 0);
    const hasSavingsAccount = Boolean(member?.savings_account_number);
    const hasSharesAccount = Boolean(member?.shares_account_number);

    const targetReady = isLoanMode
        ? Boolean(selectedLoan)
        : txMode === "shares"
            ? Boolean(member && hasSharesAccount)
            : Boolean(member && hasSavingsAccount);

    const targetLabel = isLoanMode
        ? selectedLoan
            ? `${selectedLoan.loan_number} (${selectedLoan.status})`
            : "No loan selected"
        : member
            ? txMode === "shares"
                ? member.shares_account_number || "No active shares account"
                : member.savings_account_number || "No active savings account"
            : "—";

    const typeLabel =
        TX_TYPE_OPTIONS.find((o) => o.value === txMode)?.label || "Transaction";

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");

        if (!targetReady) {
            const msg = isLoanMode
                ? "Select an active loan first."
                : "Look up a member with an active account first.";
            setSubmitError(msg);
            toast.warning("Target Required", msg);
            return;
        }
        if (!numericAmount || numericAmount <= 0) {
            const msg = "Enter a valid amount greater than KSh 0.";
            setSubmitError(msg);
            toast.warning("Invalid Amount", msg);
            return;
        }
        if ((txMode === "savings" || txMode === "shares") && numericAmount > 500000) {
            const msg = "Contributions and share purchases are capped at KSh 500,000 per entry.";
            setSubmitError(msg);
            toast.warning("Limit Exceeded", msg);
            return;
        }
        if (reference.trim().length < 3) {
            const msg = "Enter an external payment reference (minimum 3 characters).";
            setSubmitError(msg);
            toast.warning("Invalid Reference", msg);
            return;
        }

        setSubmitting(true);
        try {
            let posted;
            if (txMode === "savings" || txMode === "shares") {
                const res = await apiRequest("/api/finance/contributions", {
                    method: "POST",
                    body: JSON.stringify({
                        member_id: member.member_id,
                        account_type: txMode,
                        amount: numericAmount,
                        transaction_date: txDate,
                        channel,
                        external_reference: reference.trim(),
                        description: notes.trim() || undefined,
                    }),
                });
                posted = {
                    receiptNo: res.receipt_no,
                    typeLabel,
                    memberLabel: `${res.member_name} (${res.member_number})`,
                    targetLabel: res.destination,
                    amount: res.amount,
                    channel: res.channel,
                    reference: res.reference,
                    txDate: res.transaction_date,
                    status: "POSTED",
                };
            } else if (txMode === "repayment") {
                const res = await apiRequest("/api/finance/repayments", {
                    method: "POST",
                    body: JSON.stringify({
                        loan_id: Number(selectedLoan.loan_id),
                        amount: numericAmount,
                        repayment_date: txDate,
                        channel,
                        external_reference: reference.trim(),
                        description: notes.trim() || undefined,
                    }),
                });
                posted = {
                    receiptNo: res.receipt_no,
                    typeLabel: "Loan Repayment",
                    memberLabel: res.member,
                    targetLabel: `${res.loan_number} · Remaining Principal: ${formatKSh(res.new_balance)}`,
                    amount: res.amount,
                    channel: res.channel,
                    reference: res.reference,
                    txDate: res.repayment_date,
                    status: "POSTED",
                };
            } else {
                const res = await apiRequest("/api/finance/withdrawals", {
                    method: "POST",
                    body: JSON.stringify({
                        member_id: member.member_id,
                        amount: numericAmount,
                        channel,
                        external_reference: reference.trim(),
                        description: notes.trim() || undefined,
                    }),
                });
                posted = {
                    receiptNo: res.transaction_number,
                    typeLabel: "Savings Withdrawal",
                    memberLabel: `${res.member_name} (${member.member_number})`,
                    targetLabel: member.savings_account_number,
                    amount: res.amount,
                    channel: res.channel,
                    reference: reference.trim(),
                    txDate: getTodayEAT(),
                    status: res.requires_approval ? "PENDING (> KSh 50k Approval)" : "POSTED",
                };
            }

            setReceipt(posted);
            toast.success(
                posted.status.startsWith("PENDING")
                    ? "Withdrawal Queued"
                    : "Transaction Posted",
                `${posted.receiptNo} (${formatKSh(posted.amount)}) recorded.`
            );
            window.dispatchEvent(new Event("utimo:admin-counts-updated"));
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
        } catch (err) {
            const msg = formatApiError(
                err,
                "Failed to record transaction. Check reference and GL setup."
            );
            setSubmitError(msg);
            toast.error("Posting Failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleRecordAnother = () => {
        setReceipt(null);
        setAmount("");
        setReference("");
        setNotes("");
        setSubmitError("");
        setTxDate(getTodayEAT());
        if (member?.member_number) {
            lookupMember(member.member_number, { silentToast: true });
        }
    };

    const inputClass =
        "h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none transition-colors focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white dark:placeholder-[#95ACD4]";
    const labelClass =
        "mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]";

    return (
        <StaffLayout
            title="Record Transaction"
            icon={ArrowRightLeft}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Transactions", path: "/admin/transactions/history" },
                { label: "Record Transaction" },
            ]}
            subtitle="Post a member contribution, share purchase, loan repayment, or withdrawal directly to the ledger"
            headerActions={
                <Link
                    to="/admin/transactions/history"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    View Transaction History
                </Link>
            }
        >
            {receipt ? (
                <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-8 shadow-xs dark:border-emerald-900/50 dark:bg-[#0F294A]">
                    <div className="flex flex-col items-center text-center">
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                            <CheckCircle2 className="h-8 w-8" />
                        </div>
                        <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                            {receipt.status.startsWith("PENDING")
                                ? "Withdrawal Submitted for Approval"
                                : "Transaction Posted Successfully"}
                        </h2>
                        <p className="mt-1 text-sm text-[#475569] dark:text-[#95ACD4]">
                            Reference{" "}
                            <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                {receipt.receiptNo}
                            </strong>{" "}
                            has been recorded in the ledger.
                        </p>
                    </div>

                    <dl className="mt-6 space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-sm dark:border-[#1E3A5F] dark:bg-[#183152]/60">
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">Type</dt>
                            <dd className="font-semibold text-[#0F294A] dark:text-white">
                                {receipt.typeLabel}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">Member</dt>
                            <dd className="text-right font-semibold text-[#0F294A] dark:text-white">
                                {receipt.memberLabel}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">Account / Loan</dt>
                            <dd className="text-right font-medium text-[#0F294A] dark:text-white">
                                {receipt.targetLabel}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">Amount</dt>
                            <dd className="tabular-nums font-bold text-[#1D5BB8] dark:text-[#60A5FA]">
                                {formatKSh(receipt.amount)}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">Channel</dt>
                            <dd className="font-medium text-[#0F294A] dark:text-white">
                                {receipt.channel}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">External Ref</dt>
                            <dd className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                {receipt.reference}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                            <dt className="text-[#64748B] dark:text-[#95ACD4]">Status</dt>
                            <dd className="font-semibold text-[#006D30] dark:text-emerald-300">
                                {receipt.status}
                            </dd>
                        </div>
                    </dl>

                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <button
                            type="button"
                            onClick={() => printReceipt(receipt)}
                            className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] px-4 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:text-white dark:hover:bg-[#183152]"
                        >
                            <Printer className="h-4 w-4" />
                            Print Receipt
                        </button>
                        <button
                            type="button"
                            onClick={handleRecordAnother}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395]"
                        >
                            <Receipt className="h-4 w-4" />
                            Record Another
                        </button>
                    </div>
                </div>
            ) : (
                <form
                    onSubmit={handleSubmit}
                    className="grid grid-cols-1 gap-6 lg:grid-cols-3"
                >
                    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 lg:col-span-2 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            Transaction Details
                        </h2>
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#95ACD4]">
                            Uses the same double-entry ledger API as Finance &amp; Accounts.
                        </p>

                        <div className="mt-5 space-y-4">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <label className="block">
                                    <span className={labelClass}>Transaction Type *</span>
                                    <select
                                        value={txMode}
                                        onChange={(e) => {
                                            setTxMode(e.target.value);
                                            setSubmitError("");
                                        }}
                                        className={inputClass}
                                    >
                                        {TX_TYPE_OPTIONS.map((opt) => (
                                            <option key={opt.value} value={opt.value}>
                                                {opt.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label className="block">
                                    <span className={labelClass}>Payment Channel *</span>
                                    <select
                                        value={channel}
                                        onChange={(e) => setChannel(e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="M-Pesa Paybill">M-Pesa Paybill</option>
                                        <option value="Co-op Collections">Co-op Collections</option>
                                        <option value="KCB Bank Transfer">KCB Bank Transfer</option>
                                        <option value="Cash Drawer (HQ)">Cash Drawer (HQ)</option>
                                    </select>
                                </label>
                            </div>

                            {isLoanMode ? (
                                <label className="block">
                                    <span className={labelClass}>Select Loan Account *</span>
                                    <select
                                        required
                                        value={selectedLoanId}
                                        onChange={(e) => {
                                            setSelectedLoanId(e.target.value);
                                            setSubmitError("");
                                        }}
                                        disabled={loadingLoans}
                                        className={inputClass}
                                    >
                                        <option value="">
                                            {loadingLoans
                                                ? "Loading active loans..."
                                                : "— Choose a repayable loan —"}
                                        </option>
                                        {loans.map((loan) => (
                                            <option key={loan.loan_id} value={loan.loan_id}>
                                                {loan.loan_number} — {loan.member_name} ({loan.member_number}) · Bal: {formatKSh(loan.balance)}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            ) : (
                                <div>
                                    <span className={labelClass}>Member Number *</span>
                                    <div className="flex gap-2">
                                        <div className="relative flex-1">
                                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                                            <input
                                                type="text"
                                                placeholder="Enter member number (e.g. UTM-01042)"
                                                value={memberNumberInput}
                                                onChange={(e) => {
                                                    setMemberNumberInput(e.target.value);
                                                    if (
                                                        member &&
                                                        e.target.value.trim().toUpperCase() !==
                                                        member.member_number.toUpperCase()
                                                    ) {
                                                        setMember(null);
                                                    }
                                                    setLookupError("");
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        lookupMember(memberNumberInput);
                                                    }
                                                }}
                                                className={`${inputClass} pl-9 uppercase tabular-nums`}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            disabled={lookingUp}
                                            onClick={() => lookupMember(memberNumberInput)}
                                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 text-sm font-semibold text-white hover:bg-[#004395] disabled:opacity-60"
                                        >
                                            {lookingUp && <Loader2 className="h-4 w-4 animate-spin" />}
                                            {lookingUp ? "Searching..." : "Look Up"}
                                        </button>
                                    </div>
                                    {lookupError && (
                                        <p className="mt-1.5 text-xs font-medium text-[#BF0715] dark:text-rose-400">
                                            {lookupError}
                                        </p>
                                    )}
                                    {member && !lookupError && (
                                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            Found: {member.full_name} ({member.member_number})
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <label className="block">
                                    <span className={labelClass}>Amount (KSh) *</span>
                                    <input
                                        type="number"
                                        min="1"
                                        step="0.01"
                                        required
                                        placeholder="e.g. 5000"
                                        value={amount}
                                        onChange={(e) => {
                                            setAmount(e.target.value);
                                            if (submitError) setSubmitError("");
                                        }}
                                        className={`${inputClass} font-semibold tabular-nums`}
                                    />
                                </label>

                                <label className="block">
                                    <span className={labelClass}>Transaction Date *</span>
                                    <input
                                        type="date"
                                        required
                                        disabled={txMode === "withdrawal"}
                                        value={txDate}
                                        onChange={(e) => setTxDate(e.target.value)}
                                        className={`${inputClass} disabled:opacity-60`}
                                    />
                                </label>
                            </div>

                            <div>
                                <label className="block">
                                    <span className={labelClass}>
                                        External / Internal Payment Reference *
                                    </span>
                                    <input
                                        type="text"
                                        required
                                        placeholder="e.g. MP-20261229-8841"
                                        value={reference}
                                        onChange={(e) => {
                                            setReference(e.target.value);
                                            if (submitError) setSubmitError("");
                                        }}
                                        className={`${inputClass} tabular-nums`}
                                    />
                                </label>
                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    {txMode === "withdrawal"
                                        ? "Withdrawals above KSh 50,000 enter PENDING approval queue"
                                        : "Duplicate references rejected server-side"}
                                </p>
                            </div>

                            <label className="block">
                                <span className={labelClass}>Narration / Notes</span>
                                <textarea
                                    rows={3}
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="Optional memo for the ledger entry..."
                                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] focus:ring-2 focus:ring-[#1D5BB8]/15 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                                />
                            </label>

                            {submitError && (
                                <div className="rounded-lg border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                                    {submitError}
                                </div>
                            )}
                        </div>
                    </section>

                    <div className="space-y-4">
                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E3A5F]">
                                <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                    {isLoanMode ? "Selected Loan" : "Selected Member"}
                                </h3>
                                <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${targetReady
                                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/70 dark:text-emerald-300"
                                            : "bg-slate-100 text-slate-600 dark:bg-[#183152] dark:text-[#95ACD4]"
                                        }`}
                                >
                                    {targetReady ? "Ready" : "Required"}
                                </span>
                            </div>

                            {isLoanMode ? (
                                <dl className="mt-3 space-y-2 text-sm">
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#64748B] dark:text-[#95ACD4]">Member</dt>
                                        <dd className="text-right font-semibold text-[#0F294A] dark:text-white">
                                            {selectedLoan ? selectedLoan.member_name : "—"}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#64748B] dark:text-[#95ACD4]">Principal Balance</dt>
                                        <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                            {selectedLoan ? formatKSh(selectedLoan.balance) : "—"}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#64748B] dark:text-[#95ACD4]">Next Installment</dt>
                                        <dd className="tabular-nums font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {selectedLoan
                                                ? formatKSh(selectedLoan.scheduled_installment)
                                                : "—"}
                                        </dd>
                                    </div>
                                </dl>
                            ) : (
                                <dl className="mt-3 space-y-2 text-sm">
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#64748B] dark:text-[#95ACD4]">Member</dt>
                                        <dd className="text-right font-semibold text-[#0F294A] dark:text-white">
                                            {member
                                                ? `${member.full_name} (${member.member_number})`
                                                : "—"}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#64748B] dark:text-[#95ACD4]">Current Savings</dt>
                                        <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                            {member ? formatKSh(member.current_savings) : "—"}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-[#64748B] dark:text-[#95ACD4]">Current Shares</dt>
                                        <dd className="tabular-nums font-semibold text-[#0F294A] dark:text-white">
                                            {member ? formatKSh(member.current_shares) : "—"}
                                        </dd>
                                    </div>
                                </dl>
                            )}
                        </section>

                        <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                            <h3 className="border-b border-[#E2E8F0] pb-3 text-sm font-semibold text-[#0F294A] dark:border-[#1E3A5F] dark:text-white">
                                Confirmation Summary
                            </h3>
                            <dl className="mt-3 space-y-2 text-sm">
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Type</dt>
                                    <dd className="font-medium text-[#0F294A] dark:text-white">
                                        {typeLabel}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Target</dt>
                                    <dd className="text-right font-medium text-[#0F294A] dark:text-white">
                                        {targetLabel}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Amount</dt>
                                    <dd className="tabular-nums font-bold text-[#1D5BB8] dark:text-[#60A5FA]">
                                        {formatKSh(numericAmount)}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Channel</dt>
                                    <dd className="font-medium text-[#0F294A] dark:text-white">
                                        {channel}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt className="text-[#64748B] dark:text-[#95ACD4]">Reference</dt>
                                    <dd className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                        {reference.trim() || "—"}
                                    </dd>
                                </div>
                            </dl>

                            <button
                                type="submit"
                                disabled={submitting || !targetReady}
                                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {submitting ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <ArrowRightLeft className="h-4 w-4" />
                                )}
                                {submitting ? "Posting..." : `Confirm & Post ${typeLabel}`}
                            </button>
                        </section>
                    </div>
                </form>
            )}
        </StaffLayout>
    );
}