import { useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowLeft,
    CheckCircle2,
    AlertTriangle,
    Printer,
    Receipt,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const LOANS = [
    {
        loanRef: "LN-2025-0284",
        member: "Grace Wanjiku Mwangi (UTM-01042)",
        balance: 142800,
        scheduledInstallment: 14500,
        installmentNo: 9,
        interestPortion: 1430,
        nextDueDate: "05 Feb 2027",
    },
    {
        loanRef: "LN-2025-0199",
        member: "Samuel Njoroge (UTM-00819)",
        balance: 198400,
        scheduledInstallment: 18200,
        installmentNo: 11,
        interestPortion: 1980,
        nextDueDate: "10 Feb 2027",
    },
];

export default function FinanceRecordLoanRepaymentPage() {
    const [selectedRef, setSelectedRef] = useState("LN-2025-0284");
    const [amount, setAmount] = useState("14500");
    const [repayDate, setRepayDate] = useState("2026-12-26");
    const [channel, setChannel] = useState("M-Pesa Paybill");
    const [reference, setReference] = useState("MP-20261226-9012");
    const [posted, setPosted] = useState(null);

    const loan = LOANS.find((l) => l.loanRef === selectedRef) || LOANS[0];
    const numericAmount = Math.max(0, Number(amount || 0));
    const interestApplied = Math.min(numericAmount, loan.interestPortion);
    const principalApplied = Math.max(0, numericAmount - interestApplied);
    const newBalance = Math.max(0, loan.balance - principalApplied);
    const isMismatch =
        numericAmount > 0 && numericAmount !== loan.scheduledInstallment;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (numericAmount <= 0 || !reference.trim()) return;
        setPosted({
            receiptNo: `RPY-2026-${Math.floor(1305 + Math.random() * 400)}`,
            loanRef: loan.loanRef,
            member: loan.member,
            amount: numericAmount,
            principalApplied,
            interestApplied,
            newBalance,
            reference,
            channel,
            repayDate,
        });
    };

    if (posted) {
        return (
            <FinanceLayout title="Loan Repayment Posted">
                <div className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-white p-8 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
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
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Member</dt>
                            <dd className="font-semibold text-[#0F294A] dark:text-white">{posted.member}</dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Total Applied</dt>
                            <dd className="font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                KSh {posted.amount.toLocaleString()}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Principal / Interest</dt>
                            <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                KSh {posted.principalApplied.toLocaleString()} / KSh{" "}
                                {posted.interestApplied.toLocaleString()}
                            </dd>
                        </div>
                        <div className="flex justify-between">
                            <dt className="text-slate-500 dark:text-slate-400">Updated Balance</dt>
                            <dd className="font-bold text-[#006D30] tabular-nums dark:text-emerald-400">
                                KSh {posted.newBalance.toLocaleString()}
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
                            onClick={() => setPosted(null)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                        >
                            <Receipt className="h-4 w-4" />
                            Post Another
                        </button>
                    </div>
                </div>
            </FinanceLayout>
        );
    }

    return (
        <FinanceLayout title="Record Loan Repayment">
            <div className="mb-4">
                <Link
                    to="/finance"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Finance Dashboard
                </Link>
            </div>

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
                            Member &amp; Loan Reference
                        </label>
                        <select
                            value={selectedRef}
                            onChange={(e) => {
                                const next = LOANS.find((l) => l.loanRef === e.target.value);
                                setSelectedRef(e.target.value);
                                if (next) setAmount(String(next.scheduledInstallment));
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            {LOANS.map((l) => (
                                <option key={l.loanRef} value={l.loanRef}>
                                    {l.loanRef} — {l.member}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="rounded-lg bg-[#F8FAFC] p-4 border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Current Loan Balance
                            </p>
                            <p className="mt-1 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                KSh {loan.balance.toLocaleString()}
                            </p>
                        </div>
                        <div className="rounded-lg bg-[#F8FAFC] p-4 border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Scheduled Installment (#{loan.installmentNo})
                            </p>
                            <p className="mt-1 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                KSh {loan.scheduledInstallment.toLocaleString()}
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
                                required
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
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
                                onChange={(e) => setChannel(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option>M-Pesa Paybill</option>
                                <option>Bank Transfer</option>
                                <option>Co-op Collections</option>
                                <option>Cash Drawer (HQ)</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Payment Reference
                            </label>
                            <input
                                type="text"
                                required
                                value={reference}
                                onChange={(e) => setReference(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                    </div>

                    {isMismatch && (
                        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-[#FEF3C7] px-4 py-3 text-xs text-[#9B4500] dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                Entered amount differs from the scheduled installment (KSh{" "}
                                {loan.scheduledInstallment.toLocaleString()}). Partial or
                                excess payments will follow configured SACCO allocation rules.
                            </span>
                        </div>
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
                                    KSh {principalApplied.toLocaleString()}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Interest</dt>
                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                    KSh {interestApplied.toLocaleString()}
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
                                    KSh {numericAmount.toLocaleString()}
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
                                <dt className="text-slate-500 dark:text-slate-400">New Loan Balance</dt>
                                <dd className="font-bold tabular-nums text-[#006D30] dark:text-emerald-400">
                                    KSh {newBalance.toLocaleString()}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Schedule Update</dt>
                                <dd className="font-semibold text-[#0F294A] dark:text-white">
                                    {numericAmount >= loan.scheduledInstallment
                                        ? `Installment #${loan.installmentNo} Paid`
                                        : `Partial (#${loan.installmentNo})`}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500 dark:text-slate-400">Next Due Date</dt>
                                <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                    {loan.nextDueDate}
                                </dd>
                            </div>
                        </dl>
                        <button
                            type="submit"
                            className="mt-5 w-full rounded-lg bg-[#1D5BB8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] transition-colors cursor-pointer"
                        >
                            Confirm &amp; Post Repayment
                        </button>
                    </section>
                </div>
            </form>
        </FinanceLayout>
    );
}