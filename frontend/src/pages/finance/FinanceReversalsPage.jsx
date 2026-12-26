import { useState } from "react";
import { ShieldCheck, Search, CheckCircle2 } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const REGISTER = [
    {
        corrRef: "ADJ-2026-0192",
        origRef: "SAV-2026-4418",
        member: "Beatrice Muthoni (UTM-01105)",
        type: "Full Reversal",
        amount: "KSh 15,000",
        requestedBy: "M. Akinyi",
        status: "Pending Approval",
    },
    {
        corrRef: "ADJ-2026-0188",
        origRef: "RPY-2026-1240",
        member: "Peter Kamau (UTM-00612)",
        type: "Account Reallocation",
        amount: "KSh 8,500",
        requestedBy: "M. Akinyi",
        status: "Approved & Posted",
    },
];

export default function FinanceReversalsPage() {
    const [lookupRef, setLookupRef] = useState("SAV-2026-4418");
    const [corrType, setCorrType] = useState("Full Reversal (KSh 15,000)");
    const [adjAmount, setAdjAmount] = useState("15000");
    const [reason, setReason] = useState(
        "Duplicate M-Pesa Paybill posting confirmed against Safaricom statement (Ref: TLK9821440). Member credited twice for 24 Dec deposit."
    );
    const [supportRef, setSupportRef] = useState(
        "MPESA-STMT-2026-12-24 · Ref TLK9821440"
    );
    const [submitted, setSubmitted] = useState(false);

    const numericAdj = Math.max(0, Number(adjAmount || 0));
    const currentSavings = 92000;
    const currentClearing = 1245200;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!reason.trim()) return;
        setSubmitted(true);
    };

    return (
        <FinanceLayout title="Reversals & Adjustments">
            {/* Immutable Policy Banner */}
            <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-[#E6F0FA] px-4 py-3.5 text-sm text-[#002E6A] dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                <div>
                    <p className="font-semibold">Immutable Ledger Policy</p>
                    <p className="mt-0.5 text-xs opacity-90">
                        Posted transactions are never deleted or overwritten. Every reversal
                        or adjustment creates a linked correction entry (ADJ-YYYY-NNNN) that
                        preserves the original transaction record for audit compliance.
                    </p>
                </div>
            </div>

            {/* Step 1: Locate Original Posted Transaction */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            1. Locate Original Posted Transaction
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Search by transaction reference, M-Pesa receipt, or member number.
                        </p>
                    </div>
                    <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                        Original Record Preserved
                    </span>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={lookupRef}
                            onChange={(e) => setLookupRef(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-medium text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>
                    <button
                        type="button"
                        className="rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                    >
                        Load Transaction
                    </button>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Original Reference</p>
                        <p className="mt-0.5 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                            SAV-2026-4418
                        </p>
                        <p className="text-xs font-medium text-[#006D30] dark:text-emerald-400">
                            Posted · 24 Dec 2026, 15:18
                        </p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Member</p>
                        <p className="mt-0.5 text-sm font-semibold text-[#0F294A] dark:text-white">
                            Beatrice Muthoni
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            UTM-01105 · KBU 412J
                        </p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Posted Amount &amp; Channel</p>
                        <p className="mt-0.5 text-sm font-bold text-[#0F294A] tabular-nums dark:text-white">
                            KSh 15,000
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            M-Pesa Paybill · 522533
                        </p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Linked Correction Status</p>
                        <p className="mt-0.5 text-sm font-semibold text-[#0F294A] tabular-nums dark:text-white">
                            ADJ-2026-0192
                        </p>
                        <span className="mt-1 inline-flex rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300">
                            Pending Supervisor Approval
                        </span>
                    </div>
                </div>
            </section>

            {/* Step 2 & Pre-Submission Preview */}
            <form
                onSubmit={handleSubmit}
                className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3"
            >
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 space-y-4 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="text-base font-semibold text-[#0F294A] pb-3 border-b border-slate-100 dark:border-slate-800 dark:text-white">
                        2. Create Linked Correction Entry
                    </h2>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Correction Type
                            </label>
                            <select
                                value={corrType}
                                onChange={(e) => setCorrType(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                <option>Full Reversal (KSh 15,000)</option>
                                <option>Partial Adjustment</option>
                                <option>Account Reallocation</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                                Adjustment Amount (KSh)
                            </label>
                            <input
                                type="number"
                                min="1"
                                value={adjAmount}
                                onChange={(e) => setAdjAmount(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                            Required Reason &amp; Audit Justification
                        </label>
                        <textarea
                            rows={3}
                            required
                            value={reason}
                            onChange={(e) => {
                                setReason(e.target.value);
                                setSubmitted(false);
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-slate-200">
                            Supporting Document / External Reference
                        </label>
                        <input
                            type="text"
                            value={supportRef}
                            onChange={(e) => setSupportRef(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>

                    {submitted && (
                        <div className="flex items-center gap-2 rounded-lg bg-[#DCFCE7] px-4 py-3 text-xs font-semibold text-[#006D30] dark:bg-emerald-950/40 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            Linked reversal request submitted for supervisor approval.
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={() => setSubmitted(false)}
                            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                        >
                            Submit for Approval
                        </button>
                    </div>
                </section>

                {/* Pre-Submission Effect Preview */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                            Pre-Submission Effect Preview
                        </h3>
                        <span className="rounded-full bg-[#E6F0FA] px-2.5 py-0.5 text-[10px] font-semibold text-[#1D5BB8] dark:bg-blue-950/50 dark:text-blue-300">
                            Draft Preview
                        </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Balances will only update after supervisor approval and posting of{" "}
                        <strong className="text-[#0F294A] dark:text-white">ADJ-2026-0192</strong>.
                    </p>

                    <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-slate-200 text-xs space-y-1.5 dark:bg-slate-800/60 dark:border-slate-700">
                        <p className="font-semibold text-[#0F294A] dark:text-white">
                            Beatrice Muthoni · Savings Account
                        </p>
                        <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Current Posted</span>
                            <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {currentSavings.toLocaleString()}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">After Adjustment</span>
                            <span className="font-bold tabular-nums text-[#BF0715] dark:text-red-400">
                                KSh {Math.max(0, currentSavings - numericAdj).toLocaleString()}
                            </span>
                        </div>
                    </div>

                    <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-slate-200 text-xs space-y-1.5 dark:bg-slate-800/60 dark:border-slate-700">
                        <p className="font-semibold text-[#0F294A] dark:text-white">
                            M-Pesa Paybill Clearing (522533)
                        </p>
                        <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Current Posted</span>
                            <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {currentClearing.toLocaleString()}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">After Adjustment</span>
                            <span className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh {Math.max(0, currentClearing - numericAdj).toLocaleString()}
                            </span>
                        </div>
                    </div>

                    <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-slate-200 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-400">
                        <p className="font-semibold text-[#0F294A] dark:text-white">
                            Audit Trail Guarantee
                        </p>
                        <p className="mt-1">
                            Original Ref: SAV-2026-4418 (Retained)
                            <br />
                            Linked Correction: ADJ-2026-0192 (Pending Approval)
                        </p>
                    </div>
                </section>
            </form>

            {/* Register Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Linked Reversals &amp; Adjustments Register
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                        Preserves all original posted references
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-5 py-3">Correction Ref</th>
                                <th className="px-5 py-3">Original Ref</th>
                                <th className="px-5 py-3">Member</th>
                                <th className="px-5 py-3">Type</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                                <th className="px-5 py-3">Requested By</th>
                                <th className="px-5 py-3">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {REGISTER.map((row) => (
                                <tr key={row.corrRef} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <td className="px-5 py-3.5 font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                        {row.corrRef}
                                    </td>
                                    <td className="px-5 py-3.5 font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                        {row.origRef}
                                    </td>
                                    <td className="px-5 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                        {row.member}
                                    </td>
                                    <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                                        {row.type}
                                    </td>
                                    <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        {row.amount}
                                    </td>
                                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                                        {row.requestedBy}
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <span
                                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${row.status.includes("Approved")
                                                    ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                    : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                }`}
                                        >
                                            {row.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </FinanceLayout>
    );
}