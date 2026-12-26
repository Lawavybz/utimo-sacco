import { useState } from "react";
import { Link } from "react-router-dom";
import {
    CheckCircle2,
    ShieldCheck,
    Receipt,
    Printer,
    ArrowLeft,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const MEMBERS = [
    {
        id: "UTM-01042",
        name: "Grace Wanjiku Mwangi",
        savingsAccount: "SAV-01042",
        sharesAccount: "SHR-01042",
        currentSavings: 485200,
        currentShares: 120000,
    },
    {
        id: "UTM-00642",
        name: "Peter Kamau Njoroge",
        savingsAccount: "SAV-00642",
        sharesAccount: "SHR-00642",
        currentSavings: 540000,
        currentShares: 150000,
    },
];

export default function FinanceRecordContributionPage() {
    const [memberId, setMemberId] = useState("UTM-01042");
    const [accountType, setAccountType] = useState("savings");
    const [amount, setAmount] = useState("5000");
    const [txDate, setTxDate] = useState("2026-12-26");
    const [channel, setChannel] = useState("M-Pesa Paybill");
    const [reference, setReference] = useState("MP-20261226-8841");
    const [notes, setNotes] = useState("");
    const [postedReceipt, setPostedReceipt] = useState(null);

    const member = MEMBERS.find((m) => m.id === memberId) || MEMBERS[0];
    const numericAmount = Number(amount || 0);
    const destinationLabel =
        accountType === "savings"
            ? `Savings Contribution (${member.savingsAccount})`
            : `Share Capital (${member.sharesAccount})`;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!numericAmount || numericAmount <= 0 || !reference.trim()) return;
        setPostedReceipt({
            receiptNo: `SAV-2026-${Math.floor(4452 + Math.random() * 500)}`,
            memberName: member.name,
            memberId: member.id,
            destination: destinationLabel,
            amount: numericAmount,
            channel,
            reference,
            txDate,
            postedBy: "Mercy Akinyi (FIN-008)",
        });
    };

    if (postedReceipt) {
        return (
            <FinanceLayout title="Contribution Posted">
                <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-8 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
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
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                            <dd className="font-semibold text-[#0F294A] dark:text-white">
                                {postedReceipt.memberName} ({postedReceipt.memberId})
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Account</dt>
                            <dd className="font-medium text-[#0F294A] dark:text-white">
                                {postedReceipt.destination}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Amount</dt>
                            <dd className="font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                KSh {postedReceipt.amount.toLocaleString()}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Channel</dt>
                            <dd className="font-medium text-[#0F294A] dark:text-white">
                                {postedReceipt.channel}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Reference</dt>
                            <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                {postedReceipt.reference}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Posted By</dt>
                            <dd className="font-medium text-slate-700 dark:text-slate-300">
                                {postedReceipt.postedBy}
                            </dd>
                        </div>
                    </dl>

                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            <Printer className="h-4 w-4" />
                            Print Receipt
                        </button>
                        <button
                            type="button"
                            onClick={() => setPostedReceipt(null)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                        >
                            <Receipt className="h-4 w-4" />
                            Record Another
                        </button>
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
                                Member Lookup (Number or Name)
                            </label>
                            <select
                                value={memberId}
                                onChange={(e) => setMemberId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                {MEMBERS.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.id} — {m.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                    Destination Account
                                </label>
                                <select
                                    value={accountType}
                                    onChange={(e) => setAccountType(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                                >
                                    <option value="savings">
                                        Savings Contribution ({member.savingsAccount})
                                    </option>
                                    <option value="shares">
                                        Share Capital ({member.sharesAccount})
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
                                    required
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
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
                                    <option>M-Pesa Paybill</option>
                                    <option>Co-op Collections</option>
                                    <option>KCB Bank Transfer</option>
                                    <option>Cash Drawer (HQ)</option>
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
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#006D30] dark:text-emerald-400">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Unique reference verified · Within single-deposit limit (KSh 500,000)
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
                    </div>
                </section>

                {/* Right Summary Column */}
                <div className="space-y-4">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                Selected Member &amp; Account
                            </h3>
                            <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                                Account Active
                            </span>
                        </div>
                        <dl className="mt-3 space-y-2 text-sm">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                                <dd className="font-semibold text-[#0F294A] text-right dark:text-white">
                                    {member.name.split(" ").slice(0, 2).join(" ")} ({member.id})
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Current Savings</dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    KSh {member.currentSavings.toLocaleString()}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Current Shares</dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    KSh {member.currentShares.toLocaleString()}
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
                                    {accountType === "savings" ? "Savings Contribution" : "Share Capital"}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-500 dark:text-slate-400">Amount</dt>
                                <dd className="font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                    KSh {numericAmount.toLocaleString()}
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
                                    {reference || "—"}
                                </dd>
                            </div>
                        </dl>
                        <button
                            type="submit"
                            className="mt-5 w-full rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer"
                        >
                            Confirm &amp; Post Contribution
                        </button>
                    </section>
                </div>
            </form>
        </FinanceLayout>
    );
}