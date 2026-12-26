import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const ITEMS = [
    {
        date: "25 Dec",
        stmtRef: "KCB-STMT-99210",
        stmtDesc: "Fleet Remittance Batch #44",
        ledger: "No matching ledger entry",
        amount: "KSh 12,000",
        status: "Unmatched",
        action: "Post Missing Deposit",
        to: "/finance/transactions/contribution",
    },
    {
        date: "24 Dec",
        stmtRef: "KCB-STMT-99104",
        stmtDesc: "Direct Deposit — Plate KCD 881M",
        ledger: "Pending member allocation",
        amount: "KSh 3,000",
        status: "Unmatched",
        action: "Link to Member",
        to: "/finance/transactions/contribution",
    },
    {
        date: "24 Dec",
        stmtRef: "MPESA-TLK9821440",
        stmtDesc: "Single Paybill Credit",
        ledger: "SAV-2026-4418 · Linked to ADJ-2026-0192",
        amount: "KSh 15,000",
        status: "Duplicate",
        action: "View Reversal",
        to: "/finance/transactions/reversals",
    },
    {
        date: "26 Dec",
        stmtRef: "KCB-STMT-99301",
        stmtDesc: "S. Njoroge Loan Repayment",
        ledger: "RPY-2026-1304 · Posted 11:15 EAT",
        amount: "KSh 18,200",
        status: "Matched",
        action: "Verified",
        to: null,
    },
    {
        date: "26 Dec",
        stmtRef: "KCB-STMT-99298",
        stmtDesc: "J. Otieno Withdrawal Payout",
        ledger: "WDR-2026-0811 · Posted 10:20 EAT",
        amount: "KSh 42,000",
        status: "Matched",
        action: "Verified",
        to: null,
    },
];

export default function FinanceReconciliationPage() {
    const [filterTab, setFilterTab] = useState("All");
    const [note, setNote] = useState(
        "KSh 15,000 variance traced to Fleet Batch #44 (KSh 12,000) and unallocated KCD 881M deposit (KSh 3,000). Duplicate SAV-2026-4418 has pending reversal ADJ-2026-0192."
    );
    const [submitted, setSubmitted] = useState(false);

    const visibleItems =
        filterTab === "All" ? ITEMS : ITEMS.filter((i) => i.status === filterTab);

    return (
        <FinanceLayout title="Bank & Cash Reconciliation">
            {/* Header Controls */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap gap-3">
                    <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Account
                        </label>
                        <select className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                            <option>KCB Corporate Current</option>
                            <option>Co-op SACCO Collections</option>
                            <option>M-Pesa Paybill Clearing</option>
                        </select>
                    </div>
                    <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Reconciliation Period
                        </label>
                        <select className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                            <option>December 2026 (01 Dec – 26 Dec)</option>
                            <option>November 2026 (Closed)</option>
                        </select>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="rounded-full bg-[#FEF3C7] px-3 py-1 font-semibold text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300">
                        In Progress · 2 Unmatched
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                        Preparer: <strong className="text-[#0F294A] dark:text-white">M. Akinyi</strong> · Reviewer:{" "}
                        <strong className="text-[#0F294A] dark:text-white">D. Ochieng</strong>
                    </span>
                </div>
            </div>

            {/* Balance Comparison Cards */}
            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        System Ledger Balance
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 8,420,500
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Posted SACCO cash book as of 26 Dec, 11:55 EAT
                    </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Bank Statement Balance
                    </p>
                    <p className="mt-1.5 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 8,435,500
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        KCB Host-to-Host feed · 26 Dec, 11:55 EAT
                    </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Unreconciled Difference
                        </p>
                        <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[10px] font-semibold text-[#BF0715] dark:bg-red-900/40 dark:text-red-300">
                            Action Needed
                        </span>
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#BF0715] tabular-nums dark:text-red-400">
                        KSh 15,000
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Explained by 2 unmatched statement/ledger items below
                    </p>
                </div>
            </div>

            {/* Matching Table */}
            <section className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Statement vs. Ledger Entries
                    </h3>
                    <div className="flex flex-wrap gap-2">
                        {[
                            { key: "All", label: "All (5)" },
                            { key: "Unmatched", label: "Unmatched (2)" },
                            { key: "Duplicate", label: "Duplicate (1)" },
                            { key: "Matched", label: "Matched (2)" },
                        ].map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setFilterTab(tab.key)}
                                className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${filterTab === tab.key
                                        ? "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/50 dark:text-blue-300"
                                        : "border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-5 py-3">Date</th>
                                <th className="px-5 py-3">Bank Statement Entry</th>
                                <th className="px-5 py-3">System Ledger Entry</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                                <th className="px-5 py-3">Match Status</th>
                                <th className="px-5 py-3 text-right">Resolution Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {visibleItems.map((item) => {
                                const badgeClass =
                                    item.status === "Matched"
                                        ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                        : item.status === "Unmatched"
                                            ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                            : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300";
                                return (
                                    <tr key={item.stmtRef} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                        <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap dark:text-slate-400">
                                            {item.date}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <p className="font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                                {item.stmtRef}
                                            </p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                {item.stmtDesc}
                                            </p>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                                            {item.ledger}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] whitespace-nowrap dark:text-white">
                                            {item.amount}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
                                                {item.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                            {item.to ? (
                                                <Link
                                                    to={item.to}
                                                    className="text-xs font-semibold text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                                                >
                                                    {item.action}
                                                </Link>
                                            ) : (
                                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                                    {item.action}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* Resolution Note & Sign-Off */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                    Resolution Note &amp; Period Sign-Off
                </h3>
                <label className="mt-3 mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Preparer Note for Reviewer (David Ochieng)
                </label>
                <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => {
                        setNote(e.target.value);
                        setSubmitted(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />

                {submitted && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#DCFCE7] px-4 py-2.5 text-xs font-semibold text-[#006D30] dark:bg-emerald-950/40 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Reconciliation period submitted for review by David Ochieng.
                    </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Last closed period: November 2026 · Approved by D. Ochieng on 02 Dec
                        2026
                    </p>
                    <button
                        type="button"
                        onClick={() => setSubmitted(true)}
                        className="rounded-lg bg-[#1D5BB8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                    >
                        Submit for Review
                    </button>
                </div>
            </section>
        </FinanceLayout>
    );
}