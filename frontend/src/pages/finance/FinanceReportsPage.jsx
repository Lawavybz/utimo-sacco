import { useState } from "react";
import { Printer, Download } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const CATEGORIES = [
    "Daily Contributions & Collections",
    "Savings & Shares",
    "Loan Repayments",
    "Cash & Bank",
    "Reconciliation",
    "Income & Expenses",
    "Risk Reports (Informational Only)",
];

const DAILY_ROWS = [
    { date: "26 Dec 2026", channel: "M-Pesa Paybill (522533)", entries: 48, savings: "KSh 142,000", shares: "KSh 42,500", total: "KSh 184,500" },
    { date: "25 Dec 2026", channel: "Co-op Collections", entries: 36, savings: "KSh 118,000", shares: "KSh 28,000", total: "KSh 146,000" },
    { date: "24 Dec 2026", channel: "KCB Corporate + Paybill", entries: 54, savings: "KSh 168,500", shares: "KSh 35,000", total: "KSh 203,500" },
];

export default function FinanceReportsPage() {
    const [category, setCategory] = useState(CATEGORIES[0]);

    return (
        <FinanceLayout title="Finance Reports">
            {/* Category & Filter Card */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Select Report Category &amp; Filters
                    </h2>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        Currency: <strong className="text-[#0F294A] dark:text-white">KSh (Kenyan Shilling)</strong>
                    </span>
                </div>

                <div className="mb-5 flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setCategory(cat)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${category === cat
                                    ? "border-[#1D5BB8] bg-[#E6F0FA] text-[#1D5BB8] dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
                    <div>
                        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                            Period Covered
                        </label>
                        <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                            <option>01 Dec 2026 – 26 Dec 2026</option>
                            <option>01 Nov 2026 – 30 Nov 2026</option>
                        </select>
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                            Channel / Account
                        </label>
                        <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                            <option>All Channels</option>
                            <option>M-Pesa Paybill (522533)</option>
                            <option>KCB Corporate</option>
                        </select>
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                            Posting Scope
                        </label>
                        <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                            <option>Posted Transactions Only</option>
                            <option>Include Pending Entries</option>
                        </select>
                    </div>
                    <button
                        type="button"
                        className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                    >
                        Apply Filters
                    </button>
                </div>
            </section>

            {/* Printable Report Preview */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Utimo Matatu SACCO Ltd · Finance &amp; Accounts
                        </p>
                        <h3 className="mt-1 text-lg font-bold text-[#0F294A] dark:text-white">
                            {category} Report
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Period: 01 Dec 2026 – 26 Dec 2026 · Filters: All Channels, Posted
                            Only · Currency: KSh
                        </p>
                    </div>
                    <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                        <p>
                            Generated:{" "}
                            <strong className="text-[#0F294A] dark:text-white">
                                26 Dec 2026, 12:15 EAT
                            </strong>
                        </p>
                        <p>
                            Prepared by:{" "}
                            <strong className="text-[#0F294A] dark:text-white">
                                Mercy Akinyi (FIN-008)
                            </strong>
                        </p>
                        <p>Page 1 of 1</p>
                    </div>
                </div>

                <div className="my-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Posted Total (Selected Period)
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#0F294A] tabular-nums dark:text-white">
                            KSh 3,420,800
                        </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Posted Transaction Count
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#0F294A] tabular-nums dark:text-white">
                            1,142 Entries
                        </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Excluded Pending Entries
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#9B4500] tabular-nums dark:text-amber-300">
                            KSh 68,500 (4)
                        </p>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-4 py-3">Collection Date</th>
                                <th className="px-4 py-3">Channel</th>
                                <th className="px-4 py-3 text-right">Entries</th>
                                <th className="px-4 py-3 text-right">Savings</th>
                                <th className="px-4 py-3 text-right">Share Capital</th>
                                <th className="px-4 py-3 text-right">Total Posted</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {DAILY_ROWS.map((row) => (
                                <tr key={row.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <td className="px-4 py-3 font-medium text-[#0F294A] tabular-nums dark:text-white">
                                        {row.date}
                                    </td>
                                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                        {row.channel}
                                    </td>
                                    <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                        {row.entries}
                                    </td>
                                    <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                        {row.savings}
                                    </td>
                                    <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                        {row.shares}
                                    </td>
                                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {row.total}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                    Risk reports, when selected, are informational only and exclude
                    underwriting or committee controls.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <Printer className="h-4 w-4" />
                        Print Report
                    </button>
                    <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                    >
                        <Download className="h-4 w-4" />
                        Export Report
                    </button>
                </div>
            </section>
        </FinanceLayout>
    );
}