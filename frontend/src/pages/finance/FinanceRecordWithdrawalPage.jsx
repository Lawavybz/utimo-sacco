import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Loader2, Search, ShieldCheck } from "lucide-react";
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

export default function FinanceRecordWithdrawalPage() {
    const toast = useToast();

    const [memberNumberInput, setMemberNumberInput] = useState("");
    const [member, setMember] = useState(null);
    const [lookingUp, setLookingUp] = useState(false);
    const [lookupError, setLookupError] = useState("");

    const [amount, setAmount] = useState("");
    const [channel, setChannel] = useState("Bank EFT");
    const [ref, setRef] = useState("");
    const [description, setDescription] = useState("");

    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [result, setResult] = useState(null);

    const lookupMember = useCallback(
        async (rawNumber, { silentToast = false } = {}) => {
            const query = (rawNumber ?? "").trim().toUpperCase();
            setLookupError("");
            setSubmitError("");
            if (!silentToast) setResult(null);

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

    const availableBalance = Number(member?.current_savings || 0);
    const hasSavingsAccount = Boolean(member?.savings_account_number);
    const numericAmount = Number(amount || 0);
    const needsApproval = numericAmount > 50000;
    const exceedsBalance = Boolean(member) && numericAmount > availableBalance;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");
        setResult(null);

        if (!member) {
            const msg = "Look up a valid member number first.";
            setSubmitError(msg);
            toast.warning("Member Required", msg);
            return;
        }
        if (!hasSavingsAccount) {
            const msg = "This member has no active Normal Savings account for withdrawal.";
            setSubmitError(msg);
            toast.warning("Account Unavailable", msg);
            return;
        }
        if (!numericAmount || numericAmount <= 0) {
            const msg = "Enter a valid withdrawal amount greater than KSh 0.";
            setSubmitError(msg);
            toast.warning("Invalid Amount", msg);
            return;
        }
        if (numericAmount > availableBalance) {
            const msg = `Insufficient posted balance. Available: ${formatKSh(availableBalance)}.`;
            setSubmitError(msg);
            toast.warning("Insufficient Balance", msg);
            return;
        }
        if (ref.trim().length < 3) {
            const msg = "Enter a valid payout reference (minimum 3 characters).";
            setSubmitError(msg);
            toast.warning("Invalid Reference", msg);
            return;
        }

        setSubmitting(true);
        try {
            const res = await apiRequest("/api/finance/withdrawals", {
                method: "POST",
                body: JSON.stringify({
                    member_id: member.member_id,
                    amount: numericAmount,
                    channel,
                    external_reference: ref.trim(),
                    description: description.trim() || undefined,
                }),
            });

            setResult(res);
            if (res.requires_approval) {
                toast.info(
                    "Submitted for Approval",
                    `Withdrawal ${res.transaction_number} (${formatKSh(res.amount)}) is pending secondary approval.`
                );
            } else {
                toast.success(
                    "Withdrawal Posted",
                    `${res.transaction_number} (${formatKSh(res.amount)}) paid out via ${res.channel}.`
                );
            }

            setAmount("");
            setRef("");
            setDescription("");
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
            lookupMember(member.member_number, { silentToast: true });
        } catch (err) {
            const msg = formatApiError(
                err,
                "Failed to record withdrawal. Check balance, reference, and GL setup."
            );
            setSubmitError(msg);
            toast.error("Withdrawal Failed", msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <FinanceLayout title="Record Withdrawal">
            <div className="mx-auto max-w-3xl">
                <div className="mb-4 flex items-center justify-between gap-2">
                    <Link
                        to="/finance"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Finance Dashboard
                    </Link>
                    <span className="rounded-full bg-[#E6F0FA] px-3 py-1 text-xs font-semibold text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                        Approval Threshold: KSh 50,000
                    </span>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Permitted Member Withdrawal
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Available posted savings balance:{" "}
                        <strong className="tabular-nums text-[#0F294A] dark:text-white">
                            {member ? formatKSh(availableBalance) : "Look up member first"}
                        </strong>
                        {member?.savings_account_number && (
                            <span className="ml-1.5 text-slate-400">
                                ({member.savings_account_number})
                            </span>
                        )}
                    </p>

                    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                                            if (submitError) setSubmitError("");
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
                                    Found: {member.full_name} ({member.member_number}) ·{" "}
                                    {hasSavingsAccount
                                        ? `Savings: ${member.savings_account_number}`
                                        : "No active savings account"}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Withdrawal Amount (KSh)
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    step="0.01"
                                    required
                                    placeholder="e.g. 15000"
                                    value={amount}
                                    onChange={(e) => {
                                        setAmount(e.target.value);
                                        if (submitError) setSubmitError("");
                                        setResult(null);
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                />
                                {exceedsBalance && (
                                    <FieldError
                                        message={`Amount exceeds available posted balance (${formatKSh(availableBalance)}).`}
                                    />
                                )}
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Payout Channel
                                </label>
                                <select
                                    value={channel}
                                    onChange={(e) => {
                                        setChannel(e.target.value);
                                        if (submitError) setSubmitError("");
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                >
                                    <option value="Bank EFT">Bank EFT</option>
                                    <option value="M-Pesa B2C">M-Pesa B2C</option>
                                    <option value="Cash Drawer (HQ)">Cash Drawer (HQ)</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Payout Reference
                            </label>
                            <input
                                type="text"
                                required
                                placeholder="e.g. WDR-2026-0513"
                                value={ref}
                                onChange={(e) => {
                                    setRef(e.target.value);
                                    if (submitError) setSubmitError("");
                                    setResult(null);
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                Must be a unique payout reference (checked on submit)
                            </p>
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Notes / Purpose (Optional)
                            </label>
                            <textarea
                                rows={2}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Optional payout note or authorization reference..."
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>

                        {needsApproval && !exceedsBalance && (
                            <AlertBanner
                                type="warning"
                                title="Secondary Approval Required"
                                message="Withdrawals above KSh 50,000 are saved as PENDING until approved by a supervisor before payout."
                            />
                        )}

                        {submitError && (
                            <AlertBanner
                                type="error"
                                title="Could not record withdrawal"
                                message={submitError}
                                dismissible
                                onDismiss={() => setSubmitError("")}
                            />
                        )}

                        {result && (
                            <AlertBanner
                                type={result.requires_approval ? "pending" : "success"}
                                title={
                                    result.requires_approval
                                        ? "Withdrawal Submitted for Approval"
                                        : "Withdrawal Posted Successfully"
                                }
                                message={
                                    result.requires_approval
                                        ? `${result.transaction_number} for ${formatKSh(result.amount)} (${result.member_name}) is queued as PENDING supervisor approval.`
                                        : `${result.transaction_number} for ${formatKSh(result.amount)} (${result.member_name}) posted via ${result.channel}.`
                                }
                                dismissible
                                onDismiss={() => setResult(null)}
                            />
                        )}

                        <div className="flex justify-end pt-2">
                            <button
                                type="submit"
                                disabled={submitting || !member || !hasSavingsAccount || exceedsBalance}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                                {submitting
                                    ? "Processing..."
                                    : needsApproval
                                        ? "Submit for Approval"
                                        : "Confirm & Post Withdrawal"}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </FinanceLayout>
    );
}