import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import {
    CheckCircle2,
    ShieldCheck,
    Receipt,
    Printer,
    ArrowLeft,
    Loader2,
    Search,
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
    <p class="sub">Official Contribution Receipt · Finance &amp; Accounts</p>
  </div>
  <table>
    <tr><td class="label">Receipt Number</td><td class="val">${receipt.receiptNo}</td></tr>
    <tr><td class="label">Member</td><td class="val">${receipt.memberName} (${receipt.memberId})</td></tr>
    <tr><td class="label">Account Credited</td><td class="val">${receipt.destination}</td></tr>
    <tr class="amount"><td class="label">Amount Posted</td><td class="val">${formatKSh(receipt.amount)}</td></tr>
    <tr><td class="label">Payment Channel</td><td class="val">${receipt.channel}</td></tr>
    <tr><td class="label">External Reference</td><td class="val">${receipt.reference}</td></tr>
    <tr><td class="label">Transaction Date</td><td class="val">${receipt.txDate}</td></tr>
    <tr><td class="label">Posted By</td><td class="val">${receipt.postedBy}</td></tr>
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

export default function FinanceRecordContributionPage() {
    const toast = useToast();

    const [memberNumberInput, setMemberNumberInput] = useState("");
    const [member, setMember] = useState(null);
    const [lookingUp, setLookingUp] = useState(false);
    const [lookupError, setLookupError] = useState("");

    const [accountType, setAccountType] = useState("savings");
    const [amount, setAmount] = useState("");
    const [txDate, setTxDate] = useState(getTodayEAT);
    const [channel, setChannel] = useState("M-Pesa Paybill");
    const [reference, setReference] = useState("");
    const [notes, setNotes] = useState("");

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [postedReceipt, setPostedReceipt] = useState(null);

    const lookupMember = useCallback(async (rawNumber, { silentToast = false } = {}) => {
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
            if (!exact.savings_account_number && exact.shares_account_number) {
                setAccountType("shares");
            } else {
                setAccountType("savings");
            }
        } catch (err) {
            const msg = formatApiError(err, "Could not look up member.");
            setMember(null);
            setLookupError(msg);
            if (!silentToast) toast.error("Member Lookup Failed", msg);
        } finally {
            setLookingUp(false);
        }
    }, [toast]);

    const numericAmount = Number(amount || 0);
    const hasSavingsAccount = Boolean(member?.savings_account_number);
    const hasSharesAccount = Boolean(member?.shares_account_number);

    const selectedAccountNumber = member
        ? accountType === "savings"
            ? member.savings_account_number || "No active savings account"
            : member.shares_account_number || "No active shares account"
        : "—";

    const selectedAccountActive = member
        ? accountType === "savings"
            ? hasSavingsAccount
            : hasSharesAccount
        : false;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");
        if (!member) {
            const msg = "Look up a valid member number first.";
            setSubmitError(msg);
            toast.warning("Member Required", msg);
            return;
        }
        if (!selectedAccountActive) {
            const msg = `This member has no active ${accountType === "savings" ? "savings" : "share capital"
                } account.`;
            setSubmitError(msg);
            toast.warning("Account Unavailable", msg);
            return;
        }
        if (!numericAmount || numericAmount <= 0 || numericAmount > 500000) {
            const msg = "Enter an amount between KSh 1 and KSh 500,000.";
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
            const res = await apiRequest("/api/finance/contributions", {
                method: "POST",
                body: JSON.stringify({
                    member_id: member.member_id,
                    account_type: accountType,
                    amount: numericAmount,
                    transaction_date: txDate,
                    channel,
                    external_reference: reference.trim(),
                    description: notes.trim() || undefined,
                }),
            });

            setPostedReceipt({
                receiptNo: res.receipt_no,
                memberName: res.member_name,
                memberId: res.member_number,
                destination: res.destination,
                amount: res.amount,
                channel: res.channel,
                reference: res.reference,
                txDate: res.transaction_date,
                postedBy: res.posted_by,
            });
            toast.success(
                "Contribution Posted",
                `Receipt ${res.receipt_no} (${formatKSh(res.amount)}) recorded for ${res.member_number}.`
            );
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
            lookupMember(res.member_number, { silentToast: true });
        } catch (err) {
            const msg = formatApiError(
                err,
                "Failed to post contribution. Check reference and GL setup."
            );
            setSubmitError(msg);
            toast.error("Posting Failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleRecordAnother = () => {
        setPostedReceipt(null);
        setAmount("");
        setReference("");
        setNotes("");
        setSubmitError("");
        setTxDate(getTodayEAT());
    };

    if (postedReceipt) {
        return (
            <FinanceLayout title="Contribution Posted">
                <div className="mx-auto max-w-2xl space-y-4">
                    <AlertBanner
                        type="success"
                        title="Ledger Entry Posted"
                        message={`Receipt ${postedReceipt.receiptNo} for ${formatKSh(postedReceipt.amount)} is now posted and visible in the member portal.`}
                    />

                    <div className="rounded-xl border border-emerald-200 bg-white p-8 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
                        <div className="flex flex-col items-center text-center">
                            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                                <CheckCircle2 className="h-8 w-8" />
                            </div>
                            <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                                Contribution Posted Successfully
                            </h2>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                Receipt{" "}
                                <strong className="tabular-nums text-[#0F294A] dark:text-white">
                                    {postedReceipt.receiptNo}
                                </strong>{" "}
                                is now visible in the member portal.
                            </p>
                        </div>

                        <dl className="mt-6 space-y-2.5 rounded-xl bg-[#F8FAFC] p-5 text-sm border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                                <dd className="font-semibold text-[#0F294A] text-right dark:text-white">
                                    {postedReceipt.memberName} ({postedReceipt.memberId})
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Account</dt>
                                <dd className="font-medium text-[#0F294A] text-right dark:text-white">
                                    {postedReceipt.destination}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Amount</dt>
                                <dd className="font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                    {formatKSh(postedReceipt.amount)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Channel</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {postedReceipt.channel}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Reference</dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {postedReceipt.reference}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Date</dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {postedReceipt.txDate}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Posted By</dt>
                                <dd className="font-medium text-slate-700 dark:text-slate-300">
                                    {postedReceipt.postedBy}
                                </dd>
                            </div>
                        </dl>

                        <div className="mt-6 flex flex-wrap justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => printReceipt(postedReceipt)}
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <Printer className="h-4 w-4" />
                                Print Receipt
                            </button>
                            <button
                                type="button"
                                onClick={handleRecordAnother}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                            >
                                <Receipt className="h-4 w-4" />
                                Record Another
                            </button>
                        </div>
                    </div>
                </div>
            </FinanceLayout>
        );
    }

    return (
        <FinanceLayout title="Record Contribution / Deposit">
            <div className="mb-4 flex items-center justify-between gap-2">
                <Link
                    to="/finance"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Finance Dashboard
                </Link>
                <span className="rounded-full bg-[#E6F0FA] px-3 py-1 text-xs font-semibold text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                    Staff Posting Mode
                </span>
            </div>

            <form
                onSubmit={handleSubmit}
                className="grid grid-cols-1 gap-6 lg:grid-cols-3"
            >
                {/* Left Form */}
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Received Deposit Details
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Record verified member contributions received via approved SACCO
                        channels.
                    </p>

                    <div className="mt-5 space-y-4">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Member Number
                            </label>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
                                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm font-medium uppercase tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                    />
                                </div>
                                <button
                                    type="button"
                                    disabled={lookingUp}
                                    onClick={() => lookupMember(memberNumberInput)}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    {lookingUp && <Loader2 className="h-4 w-4 animate-spin" />}
                                    {lookingUp ? "Searching..." : "Look Up"}
                                </button>
                            </div>
                            <FieldError message={lookupError} />
                            {member && !lookupError && (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Found: {member.full_name} ({member.member_number})
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Destination Account
                                </label>
                                <select
                                    value={accountType}
                                    onChange={(e) => {
                                        setAccountType(e.target.value);
                                        setSubmitError("");
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                >
                                    <option value="savings">
                                        Savings Contribution (
                                        {member ? member.savings_account_number || "None" : "—"})
                                    </option>
                                    <option value="shares">
                                        Share Capital (
                                        {member ? member.shares_account_number || "None" : "—"})
                                    </option>
                                </select>
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Amount (KSh)
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    max="500000"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 5000"
                                    value={amount}
                                    onChange={(e) => {
                                        setAmount(e.target.value);
                                        if (submitError) setSubmitError("");
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Transaction Date
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={txDate}
                                    onChange={(e) => setTxDate(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Payment Channel
                                </label>
                                <select
                                    value={channel}
                                    onChange={(e) => setChannel(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                >
                                    <option value="M-Pesa Paybill">M-Pesa Paybill</option>
                                    <option value="Co-op Collections">Co-op Collections</option>
                                    <option value="KCB Bank Transfer">KCB Bank Transfer</option>
                                    <option value="Cash Drawer (HQ)">Cash Drawer (HQ)</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                External / Internal Payment Reference
                            </label>
                            <input
                                type="text"
                                required
                                placeholder="e.g. MP-20261228-8841"
                                value={reference}
                                onChange={(e) => {
                                    setReference(e.target.value);
                                    if (submitError) setSubmitError("");
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Duplicate references rejected server-side · Limit: KSh 500,000
                            </p>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Notes &amp; Supporting Slip
                            </label>
                            <textarea
                                rows={3}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Optional teller notes or batch reference..."
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>

                        {submitError && (
                            <AlertBanner
                                type="error"
                                title="Could not post contribution"
                                message={submitError}
                                dismissible
                                onDismiss={() => setSubmitError("")}
                            />
                        )}
                    </div>
                </section>

                {/* Right Summary Column */}
                <div className="space-y-4">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                Selected Member &amp; Account
                            </h3>
                            <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${!member
                                    ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                    : selectedAccountActive
                                        ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                        : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                    }`}
                            >
                                {!member
                                    ? "Lookup Needed"
                                    : selectedAccountActive
                                        ? "Account Active"
                                        : "No Active Acct"}
                            </span>
                        </div>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                                <dd className="font-semibold text-[#0F294A] text-right dark:text-white">
                                    {member
                                        ? `${member.full_name} (${member.member_number})`
                                        : "—"}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">
                                    Current Savings
                                </dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    {member ? formatKSh(member.current_savings) : "—"}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">
                                    Current Shares
                                </dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    {member ? formatKSh(member.current_shares) : "—"}
                                </dd>
                            </div>
                        </dl>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <h3 className="pb-3 border-b border-slate-100 text-sm font-semibold text-[#0F294A] dark:border-slate-800 dark:text-white">
                            Confirmation Summary
                        </h3>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Account</dt>
                                <dd className="font-medium text-[#0F294A] text-right dark:text-white">
                                    {selectedAccountNumber}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Amount</dt>
                                <dd className="font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                    {formatKSh(numericAmount)}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Channel</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {channel}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Reference</dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {reference.trim() || "—"}
                                </dd>
                            </div>
                        </dl>
                        <button
                            type="submit"
                            disabled={submitting || !selectedAccountActive}
                            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            {submitting ? "Posting..." : "Confirm & Post Contribution"}
                        </button>
                    </section>
                </div>
            </form>
        </FinanceLayout>
    );
}