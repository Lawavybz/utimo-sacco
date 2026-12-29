import { useEffect, useState } from "react";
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
    Loader2,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import { apiRequest, getDisplayUser } from "../../api/client";

function formatKSh(value) {
    const num = Number(value || 0);
    return `KSh ${num.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
}

function getGreeting(isoDate) {
    const date = isoDate ? new Date(isoDate) : new Date();
    const hour = Number(
        new Intl.DateTimeFormat("en-GB", {
            hour: "2-digit",
            hour12: false,
            timeZone: "Africa/Nairobi",
        }).format(date)
    );
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

function formatFullDateTime(isoDate) {
    if (!isoDate) return "Loading current server time...";
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    const datePart = new Intl.DateTimeFormat("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    }).format(d);
    const timePart = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    }).format(d);
    return `${datePart} · Balances & posted totals as of ${timePart} EAT`;
}

function formatShortAsOf(isoDate) {
    if (!isoDate) return "Live ledger";
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    const datePart = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        timeZone: "Africa/Nairobi",
    }).format(d);
    const timePart = new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    }).format(d);
    return `As of ${datePart}, ${timePart} EAT`;
}

function formatTxDate(isoDate) {
    if (!isoDate) return "—";
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    })
        .format(d)
        .replace(",", ",");
}

function StatusBadge({ status }) {
    const normalized = String(status || "").toUpperCase();
    let label = status || "Pending";
    let classes =
        "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300";

    if (normalized === "POSTED") {
        label = "Posted";
        classes =
            "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300";
    } else if (normalized === "PENDING") {
        label = "Pending Approval";
    } else if (normalized === "REJECTED") {
        label = "Rejected";
        classes =
            "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300";
    } else if (normalized === "REVERSED") {
        label = "Reversed";
        classes =
            "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    }

    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${classes}`}
        >
            {label}
        </span>
    );
}

export default function FinanceDashboardPage() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const activeUser = getDisplayUser({
        name: "Accountant",
        role: "Finance & Accounts",
        initials: "AC",
    });

    useEffect(() => {
        let cancelled = false;

        async function loadDashboard() {
            setLoading(true);
            setError("");
            try {
                const res = await apiRequest("/api/finance/dashboard");
                if (!cancelled) {
                    setData(res);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err?.message || "Could not load live finance dashboard data."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadDashboard();
        return () => {
            cancelled = true;
        };
    }, []);

    const kpis = data?.kpis || {
        contributions_today: 0,
        contributions_month: 0,
        repayments_today: 0,
        repayments_month: 0,
        outflows_today: 0,
        outflows_month: 0,
        cash_bank_total: 0,
        active_accounts_count: 0,
        pending_count: 0,
        pending_amount: 0,
        reconciliation: {
            unmatched_count: 0,
            difference_amount: 0,
            account_name: "No open period",
            period_label: "—",
        },
    };
    const recentTransactions = data?.recent_transactions || [];
    const recon = kpis.reconciliation || {};
    const unmatchedCount = Number(recon.unmatched_count || 0);

    return (
        <FinanceLayout title="Finance Dashboard">
            {/* Greeting & Quick Actions */}
            <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-[#0F294A] dark:text-white">
                        {getGreeting(data?.as_of_eat)}, {activeUser.name}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        {formatFullDateTime(data?.as_of_eat)}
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

            {error && (
                <div className="mb-6 flex items-center gap-2.5 rounded-xl border border-red-200 bg-[#FEE2E2]/70 px-4 py-3 text-sm text-[#BF0715] dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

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
                        {formatKSh(kpis.contributions_today)}{" "}
                        <span className="text-sm font-normal text-slate-500">today</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        This Month:{" "}
                        <strong className="text-[#0F294A] dark:text-slate-200">
                            {formatKSh(kpis.contributions_month)}
                        </strong>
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
                        {formatKSh(kpis.repayments_today)}{" "}
                        <span className="text-sm font-normal text-slate-500">today</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        This Month:{" "}
                        <strong className="text-[#0F294A] dark:text-slate-200">
                            {formatKSh(kpis.repayments_month)}
                        </strong>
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
                        {formatKSh(kpis.outflows_today)}{" "}
                        <span className="text-sm font-normal text-slate-500">today</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        This Month:{" "}
                        <strong className="text-[#0F294A] dark:text-slate-200">
                            {formatKSh(kpis.outflows_month)}
                        </strong>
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
                        {formatKSh(kpis.cash_bank_total)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        Across {kpis.active_accounts_count}{" "}
                        {kpis.active_accounts_count === 1 ? "account" : "accounts"} ·{" "}
                        {formatShortAsOf(data?.as_of_eat)}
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
                        {kpis.pending_count}{" "}
                        {kpis.pending_count === 1 ? "Transaction" : "Transactions"}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#9B4500] tabular-nums dark:text-amber-300">
                        {formatKSh(kpis.pending_amount)} excluded from posted totals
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
                        {unmatchedCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#BF0715] dark:bg-red-900/40 dark:text-red-300">
                                <AlertCircle className="h-3 w-3" />
                                {unmatchedCount} Unmatched
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300">
                                Reconciled
                            </span>
                        )}
                    </div>
                    <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        {formatKSh(recon.difference_amount)}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {recon.account_name || "No open period"} ·{" "}
                        {recon.period_label || "—"} period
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
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Loading live transactions...
                        </div>
                    ) : recentTransactions.length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                            No financial transactions recorded yet. Use{" "}
                            <Link
                                to="/finance/transactions/contribution"
                                className="font-semibold text-[#1D5BB8] hover:underline dark:text-blue-400"
                            >
                                Record Contribution
                            </Link>{" "}
                            to post your first entry.
                        </div>
                    ) : (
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
                                {recentTransactions.map((tx) => (
                                    <tr
                                        key={tx.id || tx.ref}
                                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    >
                                        <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                            {formatTxDate(tx.date)}
                                        </td>
                                        <td className="px-5 py-3.5 font-semibold text-[#1D5BB8] tabular-nums whitespace-nowrap dark:text-blue-400">
                                            <Link to="/finance/transactions/history">
                                                {tx.ref}
                                            </Link>
                                        </td>
                                        <td className="px-5 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                            {tx.member}
                                        </td>
                                        <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                                            {tx.type}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-semibold text-[#0F294A] tabular-nums whitespace-nowrap dark:text-white">
                                            {formatKSh(tx.amount)}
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
                    )}
                </div>
            </section>
        </FinanceLayout>
    );
}