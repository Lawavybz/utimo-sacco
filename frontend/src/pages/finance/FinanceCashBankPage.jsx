import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckSquare } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const ACCOUNTS = [
    {
        category: "Bank · Current",
        name: "KCB Corporate Current",
        acctNo: "Acct: 0114-8829-10",
        balance: "KSh 8,420,500",
        sync: "Sync: KCB Host-to-Host · 11:55 EAT",
        badge: "2 Unmatched",
        badgeTone: "amber",
    },
    {
        category: "Bank · Collections",
        name: "Co-op SACCO Collections",
        acctNo: "Acct: 0112-4402-88",
        balance: "KSh 4,910,250",
        sync: "Sync: Co-op Bank API · 11:45 EAT",
        badge: "Synced",
        badgeTone: "green",
    },
    {
        category: "Mobile Money",
        name: "M-Pesa Paybill Clearing",
        acctNo: "Paybill: 522533",
        balance: "KSh 1,245,200",
        sync: "Sync: Safaricom Daraja · 12:08 EAT",
        badge: "Live",
        badgeTone: "green",
    },
    {
        category: "Physical Cash",
        name: "Nairobi Main Petty Cash",
        acctNo: "Vault: HQ-CASH-01",
        balance: "KSh 244,500",
        sync: "Verified by M. Akinyi · 09:00 EAT",
        badge: "Counted",
        badgeTone: "blue",
    },
];

const ACTIVITY = [
    {
        date: "26 Dec, 11:42",
        ref: "SAV-2026-4451",
        account: "M-Pesa Paybill",
        desc: "Savings Contribution — Grace Wanjiku (UTM-01042)",
        direction: "Inflow",
        amount: "KSh 3,500",
        status: "Posted",
        isCash: false,
    },
    {
        date: "26 Dec, 11:15",
        ref: "RPY-2026-1304",
        account: "KCB Corporate",
        desc: "Loan Repayment — Samuel Njoroge (UTM-00819)",
        direction: "Inflow",
        amount: "KSh 18,200",
        status: "Posted",
        isCash: false,
    },
    {
        date: "26 Dec, 10:20",
        ref: "WDR-2026-0811",
        account: "KCB Corporate",
        desc: "Approved Savings Withdrawal — John Otieno (UTM-00492)",
        direction: "Outflow",
        amount: "KSh 42,000",
        status: "Posted",
        isCash: false,
    },
    {
        date: "25 Dec, 16:05",
        ref: "KCB-STMT-99210",
        account: "KCB Corporate",
        desc: "Unmatched Bank Credit — Fleet Remittance Batch #44",
        direction: "Inflow",
        amount: "KSh 12,000",
        status: "Unmatched",
        isCash: false,
    },
    {
        date: "25 Dec, 14:30",
        ref: "COOP-2026-3108",
        account: "Co-op Collections",
        desc: "Route 105 Daily Fleet Remittance (14 Members)",
        direction: "Inflow",
        amount: "KSh 48,500",
        status: "Pending Clearing",
        isCash: false,
    },
    {
        date: "24 Dec, 15:00",
        ref: "PCV-2026-0114",
        account: "Petty Cash",
        desc: "Office Stationery & Receipt Books (Voucher #114)",
        direction: "Outflow",
        amount: "KSh 4,800",
        status: "Posted",
        isCash: true,
    },
];

export default function FinanceCashBankPage({ view = "all" }) {
    const [accountFilter, setAccountFilter] = useState(
        view === "cash" ? "Petty Cash" : "All"
    );
    const [directionFilter, setDirectionFilter] = useState("All");

    const pageTitle =
        view === "cash"
            ? "Cash Book"
            : view === "bank"
                ? "Bank Activity"
                : "Cash & Bank Accounts";

    const filteredActivity = useMemo(() => {
        return ACTIVITY.filter((item) => {
            const matchesAcct =
                accountFilter === "All" || item.account === accountFilter;
            const matchesBank = view !== "bank" || !item.isCash;
            const matchesDir =
                directionFilter === "All" || item.direction === directionFilter;
            return matchesAcct && matchesBank && matchesDir;
        });
    }, [accountFilter, directionFilter, view]);

    return (
        <FinanceLayout title={pageTitle}>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        Total Cash &amp; Bank: KSh 14,820,450
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                        Posted ledger balances across 4 active SACCO accounts · As of 26 Dec
                        2026, 12:10 EAT
                    </p>
                </div>
                <Link
                    to="/finance/reconciliation"
                    className="inline-flex items-center gap-2 self-start rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395]"
                >
                    <CheckSquare className="h-4 w-4" />
                    Open Reconciliation
                </Link>
            </div>

            {/* Account Balance Cards */}
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {ACCOUNTS.map((acct) => {
                    const badgeClass =
                        acct.badgeTone === "green"
                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                            : acct.badgeTone === "amber"
                                ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                : "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300";
                    return (
                        <div
                            key={acct.name}
                            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                    {acct.category}
                                </span>
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}>
                                    {acct.badge}
                                </span>
                            </div>
                            <h3 className="mt-2 text-sm font-semibold text-[#0F294A] dark:text-white">
                                {acct.name}
                            </h3>
                            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                {acct.acctNo}
                            </p>
                            <p className="mt-3 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                {acct.balance}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {acct.sync}
                            </p>
                        </div>
                    );
                })}
            </div>

            {/* Activity Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                    <div>
                        <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            Cash Book &amp; Bank Activity
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Every inflow and outflow is traceable to a posted ledger or bank
                            statement entry.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <select
                            value={accountFilter}
                            onChange={(e) => setAccountFilter(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            <option value="All">All 4 Accounts</option>
                            <option>KCB Corporate</option>
                            <option>Co-op Collections</option>
                            <option>M-Pesa Paybill</option>
                            <option>Petty Cash</option>
                        </select>
                        <select
                            value={directionFilter}
                            onChange={(e) => setDirectionFilter(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            <option value="All">All Directions</option>
                            <option>Inflow</option>
                            <option>Outflow</option>
                        </select>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-5 py-3">Date &amp; Time</th>
                                <th className="px-5 py-3">Reference</th>
                                <th className="px-5 py-3">Account</th>
                                <th className="px-5 py-3">Description</th>
                                <th className="px-5 py-3">Direction</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                                <th className="px-5 py-3">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredActivity.map((row) => {
                                const statusClass =
                                    row.status === "Posted"
                                        ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                        : row.status === "Unmatched"
                                            ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                            : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300";
                                return (
                                    <tr key={row.ref} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                        <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                            {row.date}
                                        </td>
                                        <td className="px-5 py-3.5 font-semibold text-[#1D5BB8] tabular-nums whitespace-nowrap dark:text-blue-400">
                                            {row.ref}
                                        </td>
                                        <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap dark:text-slate-300">
                                            {row.account}
                                        </td>
                                        <td className="px-5 py-3.5 text-[#0F294A] dark:text-slate-200">
                                            {row.desc}
                                        </td>
                                        <td
                                            className={`px-5 py-3.5 text-xs font-semibold ${row.direction === "Inflow"
                                                    ? "text-[#006D30] dark:text-emerald-400"
                                                    : "text-[#BF0715] dark:text-red-400"
                                                }`}
                                        >
                                            {row.direction}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] whitespace-nowrap dark:text-white">
                                            {row.amount}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${statusClass}`}>
                                                {row.status}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </FinanceLayout>
    );
}