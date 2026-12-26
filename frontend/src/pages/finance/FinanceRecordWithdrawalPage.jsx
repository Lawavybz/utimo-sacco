import { useState } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

export default function FinanceRecordWithdrawalPage() {
    const [member, setMember] = useState("UTM-00642 — Peter Kamau Njoroge");
    const [amount, setAmount] = useState("42000");
    const [channel, setChannel] = useState("Bank EFT");
    const [ref, setRef] = useState("WDR-2026-0513");
    const [posted, setPosted] = useState(false);

    const availableBalance = 540000;
    const numericAmount = Number(amount || 0);
    const needsApproval = numericAmount > 50000;

    return (
        <FinanceLayout title="Record Withdrawal">
            <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                    Permitted Member Withdrawal
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Available unencumbered balance: <strong className="tabular-nums text-[#0F294A] dark:text-white">KSh {availableBalance.toLocaleString()}</strong>
                </p>

                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setPosted(true);
                    }}
                    className="mt-5 space-y-4"
                >
                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                            Member &amp; Account
                        </label>
                        <select
                            value={member}
                            onChange={(e) => setMember(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            <option>UTM-00642 — Peter Kamau Njoroge</option>
                            <option>UTM-01042 — Grace Wanjiku Mwangi</option>
                        </select>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Withdrawal Amount (KSh)
                            </label>
                            <input
                                type="number"
                                min="1"
                                max={availableBalance}
                                value={amount}
                                onChange={(e) => {
                                    setAmount(e.target.value);
                                    setPosted(false);
                                }}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Payout Channel
                            </label>
                            <select
                                value={channel}
                                onChange={(e) => setChannel(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option>Bank EFT</option>
                                <option>M-Pesa B2C</option>
                                <option>Cash Drawer (HQ)</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                            Payout Reference
                        </label>
                        <input
                            type="text"
                            value={ref}
                            onChange={(e) => setRef(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    {needsApproval && (
                        <div className="flex items-start gap-2 rounded-lg bg-[#FEF3C7] px-4 py-3 text-xs text-[#9B4500] dark:bg-amber-950/40 dark:text-amber-200">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                Withdrawals above KSh 50,000 require secondary supervisor
                                approval before payout.
                            </span>
                        </div>
                    )}

                    {posted && (
                        <div className="flex items-center gap-2 rounded-lg bg-[#DCFCE7] px-4 py-3 text-xs font-semibold text-[#006D30] dark:bg-emerald-950/40 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            Withdrawal {ref} recorded for KSh {numericAmount.toLocaleString()}.
                        </div>
                    )}

                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            className="rounded-lg bg-[#1D5BB8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                        >
                            {needsApproval ? "Submit for Approval" : "Confirm & Post Withdrawal"}
                        </button>
                    </div>
                </form>
            </div>
        </FinanceLayout>
    );
}