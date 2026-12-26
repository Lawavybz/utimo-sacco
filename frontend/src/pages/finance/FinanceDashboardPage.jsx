import { Link } from "react-router-dom";
import {
    PlusCircle,
    CreditCard,
    ListOrdered,
    CheckSquare,
    Landmark,
    ArrowUpFromLine,
    Clock,
    AlertCircle,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const RECENT_TRANSACTIONS = [
    {
        date: "26 Dec, 11:42",
        ref: "SAV-2026-4451",
        member: "Grace Wanjiku (UTM-01042)",
        type: "Savings Contribution",
        amount: "KSh 3,500",
        channel: "M-Pesa Paybill",
        status: "Posted",
        staff: "M. Akinyi",
    },
    {
        date: "26 Dec, 11:15",
        ref: "RPY-2026-1304",
        member: "Samuel Njoroge (UTM-00819)",
        type: "Loan Repayment",
        amount: "KSh 18,200",
        channel: "Bank Transfer",
        status: "Posted",
        staff: "M. Akinyi",
    },
    {
        date: "26 Dec, 10:50",
        ref: "ADJ-2026-0192",
        member: "Beatrice Muthoni (UTM-01105)",
        type: "Reversal Request",
        amount: "KSh 15,000",
        channel: "Internal",
        status: "Pending Approval",
        staff: "J. Mutua",
    },
    {
        date: "26 Dec, 09:30",
        ref: "WDR-2026-0512",
        member: "Peter Kamau (UTM-00642)",
        type: "Permitted Withdrawal",
        amount: "KSh 42,000",
        channel: "Bank EFT",
        status: "Posted",
        staff: "M. Akinyi",
    },
];

function StatusBadge({ status }) {
    const isPosted = status === "Posted";
    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${isPosted
                    ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                    : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                }`}
        >
            {status}
        </span>
    );
}

export default function FinanceDashboardPage() {
    return (
        <FinanceLayout title="Finance Dashboard">
            {/* Greeting & Quick Actions */}
            <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-[#0F294A] dark:text-white">
                        Good afternoon, Mercy Akinyi
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        Saturday, 26 December 2026 · Balances &amp; posted totals as of
                        12:10 EAT
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Link
                        to="/finance/transactions/contribution"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] transition-colors"
                    >
                        <PlusCircle className="h-4 w-4" />
                        Record Contribution
                    </Link>
                    <Link
                        to="/finance/transactions/repayment"
                        className="inline-flex items-center gap-2 rounded-lg border border-[#1D5BB8] bg-white px-4 py-2 text-sm font-semibold text-[#1D5BB8] hover:bg-[#E6F0FA] transition-colors dark:bg-slate-900 dark:border-blue-500 dark:text-blue-400 dark:hover:bg-blue-950/40"
                    >
                        <CreditCard className="h-4 w-4" />
                        Record Loan Repayment
                    </Link>
                    <Link
                        to="/finance/transactions/history"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <ListOrdered className="h-4 w-4" />
                        View Transactions
                    </Link>
                    <Link
                        to="/finance/reconciliation"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <CheckSquare className="h-4 w-4" />
                        Start Reconciliation
                    </Link>
                </div>
            </div>

            {/* KPI Grid */}
            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Link
                    to="/finance/reports"
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#1D5BB8]/50 transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Posted Contributions
                        </span>
                        <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                            Posted
                        </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 184,500{" "}
                        <span className="text-sm font-normal text-slate-500">today</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        This Month: <strong className="text-[#0F294A] dark:text-slate-200">KSh 3,420,800</strong>
                    </p>
                </Link>

                <Link
                    to="/finance/reports"
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#1D5BB8]/50 transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Posted Loan Repayments
                        </span>
                        <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                            Posted
                        </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 96,200{" "}
                        <span className="text-sm font-normal text-slate-500">today</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        This Month: <strong className="text-[#0F294A] dark:text-slate-200">KSh 1,890,400</strong>
                    </p>
                </Link>

                <Link
                    to="/finance/transactions/history"
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#1D5BB8]/50 transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Permitted Outflows
                        </span>
                        <ArrowUpFromLine className="h-4 w-4 text-slate-400" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 42,000{" "}
                        <span className="text-sm font-normal text-slate-500">today</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        This Month: <strong className="text-[#0F294A] dark:text-slate-200">KSh 615,000</strong>
                    </p>
                </Link>

                <Link
                    to="/finance/cash-bank"
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#1D5BB8]/50 transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Cash &amp; Bank Balances
                        </span>
                        <Landmark className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 14,820,450
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        Across 4 accounts · As of 26 Dec, 12:10 EAT
                    </p>
                </Link>

                <Link
                    to="/finance/transactions/history"
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#1D5BB8]/50 transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Awaiting Review / Posting
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300">
                            <Clock className="h-3 w-3" />
                            Pending
                        </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        4 Transactions
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#9B4500] tabular-nums dark:text-amber-300">
                        KSh 68,500 excluded from posted totals
                    </p>
                </Link>

                <Link
                    to="/finance/reconciliation"
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#1D5BB8]/50 transition-colors dark:border-slate-800 dark:bg-slate-900"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Reconciliation Attention
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#BF0715] dark:bg-red-900/40 dark:text-red-300">
                            <AlertCircle className="h-3 w-3" />
                            2 Unmatched
                        </span>
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        KSh 15,000
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        KCB Corporate · Dec 2026 period
                    </p>
                </Link>
            </div>

            {/* Recent Transactions Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                    <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Recent Transactions
                    </h3>
                    <Link
                        to="/finance/transactions/history"
                        className="text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                    >
                        Full ledger
                    </Link>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-5 py-3">Date</th>
                                <th className="px-5 py-3">Reference</th>
                                <th className="px-5 py-3">Member</th>
                                <th className="px-5 py-3">Type</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                                <th className="px-5 py-3">Channel</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3">Staff User</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {RECENT_TRANSACTIONS.map((tx) => (
                                <tr
                                    key={tx.ref}
                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                >
                                    <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                        {tx.date}
                                    </td>
                                    <td className="px-5 py-3.5 font-semibold text-[#1D5BB8] tabular-nums whitespace-nowrap dark:text-blue-400">
                                        <Link to="/finance/transactions/history">{tx.ref}</Link>
                                    </td>
                                    <td className="px-5 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                        {tx.member}
                                    </td>
                                    <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                                        {tx.type}
                                    </td>
                                    <td className="px-5 py-3.5 text-right font-semibold text-[#0F294A] tabular-nums whitespace-nowrap dark:text-white">
                                        {tx.amount}
                                    </td>
                                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-400">
                                        {tx.channel}
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <StatusBadge status={tx.status} />
                                    </td>
                                    <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap dark:text-slate-400">
                                        {tx.staff}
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