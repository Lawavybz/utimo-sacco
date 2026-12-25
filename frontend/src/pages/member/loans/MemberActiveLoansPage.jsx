import { Link } from "react-router-dom";
import {
    Calendar,
    CheckCircle2,
    FileText,
    HelpCircle,
    Info,
    Printer,
    Wallet,
} from "lucide-react";
import MemberLayout from "../../../components/MemberLayout";

const REPAYMENT_SCHEDULE = [
    { num: 7, date: "05 Nov 2026", principal: 12840, interest: 1660, total: 14500, status: "Paid" },
    { num: 8, date: "05 Dec 2026", principal: 12970, interest: 1530, total: 14500, status: "Paid" },
    { num: 9, date: "05 Jan 2027", principal: 13070, interest: 1430, total: 14500, status: "Upcoming" },
    { num: 10, date: "05 Feb 2027", principal: 13200, interest: 1300, total: 14500, status: "Scheduled" },
    { num: 11, date: "05 Mar 2027", principal: 13330, interest: 1170, total: 14500, status: "Scheduled" },
    { num: 12, date: "05 Apr 2027", principal: 13465, interest: 1035, total: 14500, status: "Scheduled" },
];

const RECORDED_REPAYMENTS = [
    { id: "RPY-2026-1194", date: "05 Dec 2026", channel: "M-Pesa Paybill", amount: 14500 },
    { id: "RPY-2026-1028", date: "05 Nov 2026", channel: "Route Check-off", amount: 14500 },
    { id: "RPY-2026-0881", date: "05 Oct 2026", channel: "M-Pesa Paybill", amount: 14500 },
    { id: "RPY-2026-0739", date: "05 Sep 2026", channel: "Bank Transfer", amount: 14500 },
];

function getScheduleBadge(status) {
    if (status === "Paid") {
        return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
    }
    if (status === "Upcoming") {
        return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
    }
    return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
}

export default function MemberActiveLoansPage() {
    return (
        <MemberLayout title="Active Loans">
            <div className="space-y-5 max-w-5xl">
                {/* Breadcrumb */}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    <Link to="/member" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
                        Home
                    </Link>{" "}
                    <span className="mx-1">›</span>
                    <span>My Loans</span>
                    <span className="mx-1">›</span>
                    <span className="font-semibold text-[#0F294A] dark:text-white">Active Loans</span>
                </p>

                {/* Facility Header Card */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                    LN-2025-0284
                                </span>
                                <span className="rounded-full bg-[#DCFCE7] dark:bg-green-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:text-green-300">
                                    Active · Current
                                </span>
                            </div>
                            <h2 className="text-xl font-bold text-[#0F294A] dark:text-white mt-1">
                                Development Loan
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Disbursed 15 Nov 2025 · Balances as of 25 Dec 2026
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2 print:hidden">
                            <Link
                                to="/member/statements"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                            >
                                <FileText className="w-3.5 h-3.5" />
                                Loan Statement
                            </Link>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Print Schedule
                            </button>
                        </div>
                    </div>

                    {/* Summary KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                <span>Outstanding Balance</span>
                                <Wallet className="w-3.5 h-3.5 text-[#1D5BB8]" />
                            </div>
                            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh 142,800
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                <span>Next Repayment Due</span>
                                <Calendar className="w-3.5 h-3.5 text-[#9B4500] dark:text-amber-400" />
                            </div>
                            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh 14,500
                            </p>
                            <p className="text-[11px] font-semibold text-[#9B4500] dark:text-amber-400 mt-0.5">
                                Due 05 Jan 2027
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Original Principal</p>
                            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                KSh 250,000
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                18 Months · 12% p.a. reducing
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-800/50 p-4">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                <span>Principal Repaid</span>
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#006D30] dark:text-green-400" />
                            </div>
                            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                KSh 107,200
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                8 of 18 installments paid
                            </p>
                        </div>
                    </div>

                    {/* Repayment Progress Bar */}
                    <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                                Repayment Progress
                            </span>
                            <span className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                42.9% repaid
                            </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-[#1D5BB8] transition-all"
                                style={{ width: "42.9%" }}
                            />
                        </div>
                    </div>

                    {/* Read-only Notice */}
                    <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 px-3.5 py-3 text-xs text-slate-600 dark:text-slate-300">
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#1D5BB8] dark:text-blue-400" />
                        <div className="space-y-1">
                            <p>
                                Repayments are posted by the SACCO office after receipt. This portal is
                                read-only and does not process payments or alter loan terms.
                            </p>
                            <Link
                                to="/member/help"
                                className="inline-flex items-center gap-1 font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline print:hidden"
                            >
                                <HelpCircle className="w-3.5 h-3.5" />
                                Repayment questions? Contact SACCO Office
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Repayment Schedule & Recorded Repayments */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Repayment Schedule
                            </h3>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                Installments 7 – 12
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[540px] text-left text-xs">
                                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">#</th>
                                        <th className="px-4 py-3 font-semibold">Due Date</th>
                                        <th className="px-4 py-3 font-semibold text-right">Principal</th>
                                        <th className="px-4 py-3 font-semibold text-right">Interest</th>
                                        <th className="px-4 py-3 font-semibold text-right">Total Due</th>
                                        <th className="px-4 py-3 font-semibold text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {REPAYMENT_SCHEDULE.map((row) => (
                                        <tr
                                            key={row.num}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                        >
                                            <td className="px-4 py-3 font-medium tabular-nums text-slate-600 dark:text-slate-300">
                                                {row.num}
                                            </td>
                                            <td className="px-4 py-3 font-medium text-[#0F294A] dark:text-white whitespace-nowrap">
                                                {row.date}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                KSh {row.principal.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                KSh {row.interest.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                KSh {row.total.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${getScheduleBadge(
                                                        row.status
                                                    )}`}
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

                    <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Recorded Repayments
                            </h3>
                            <span className="text-xs text-slate-500 dark:text-slate-400">Latest 4</span>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {RECORDED_REPAYMENTS.map((rep) => (
                                <div key={rep.id} className="py-3 flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            {rep.id}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {rep.date} · {rep.channel}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs font-bold tabular-nums text-[#0F294A] dark:text-white">
                                            KSh {rep.amount.toLocaleString()}
                                        </p>
                                        <span className="inline-flex rounded-full bg-[#DCFCE7] dark:bg-green-950/60 px-2 py-0.5 text-[10px] font-semibold text-[#006D30] dark:text-green-300 mt-0.5">
                                            Posted
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </MemberLayout>
    );
}