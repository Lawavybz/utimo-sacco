import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Printer, Download } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";

const TRANSACTIONS = [
    {
        date: "26 Dec, 11:42",
        ref: "SAV-2026-4451",
        member: "Grace Wanjiku (UTM-01042)",
        account: "SAV-01042",
        type: "Savings Contribution",
        amount: "KSh 3,500",
        channel: "M-Pesa Paybill",
        status: "Posted",
        staff: "M. Akinyi",
        action: "Details",
        actionTo: "/finance/transactions/contribution",
    },
    {
        date: "26 Dec, 11:15",
        ref: "RPY-2026-1304",
        member: "Samuel Njoroge (UTM-00819)",
        account: "LN-2025-0199",
        type: "Loan Repayment",
        amount: "KSh 18,200",
        channel: "Bank Transfer",
        status: "Posted",
        staff: "M. Akinyi",
        action: "Details",
        actionTo: "/finance/transactions/repayment",
    },
    {
        date: "24 Dec, 14:20",
        ref: "SAV-2026-4418",
        member: "Beatrice Muthoni (UTM-01105)",
        account: "SAV-01105",
        type: "Savings Contribution",
        amount: "KSh 15,000",
        channel: "Bank Transfer",
        status: "Adjustment Pending",
        staff: "J. Mutua",
        action: "Review Adj",
        actionTo: "/finance/transactions/reversals",
    },
];

export default function FinanceTransactionHistoryPage() {
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [channelFilter, setChannelFilter] = useState("All");
    const [staffFilter, setStaffFilter] = useState("All");

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return TRANSACTIONS.filter((tx) => {
            const matchesQ =
                !q ||
                tx.ref.toLowerCase().includes(q) ||
                tx.member.toLowerCase().includes(q) ||
                tx.staff.toLowerCase().includes(q) ||
                tx.account.toLowerCase().includes(q);
            const matchesType = typeFilter === "All" || tx.type === typeFilter;
            const matchesStatus = statusFilter === "All" || tx.status === statusFilter;
            const matchesChannel = channelFilter === "All" || tx.channel === channelFilter;
            const matchesStaff = staffFilter === "All" || tx.staff === staffFilter;
            return matchesQ && matchesType && matchesStatus && matchesChannel && matchesStaff;
        });
    }, [search, typeFilter, statusFilter, channelFilter, staffFilter]);

    return (
        <FinanceLayout title="Transaction History">
            {/* Action Bar */}
            <div className="mb-4 flex flex-wrap justify-end gap-2">
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                    <Printer className="h-4 w-4" />
                    Print
                </button>
                <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer"
                >
                    <Download className="h-4 w-4" />
                    Export CSV
                </button>
            </div>

            {/* Filters */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search reference, member no., or staff user..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Type: All</option>
                        <option>Savings Contribution</option>
                        <option>Loan Repayment</option>
                    </select>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Status: All</option>
                        <option>Posted</option>
                        <option>Adjustment Pending</option>
                    </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
                    <select
                        value={channelFilter}
                        onChange={(e) => setChannelFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Channel: All</option>
                        <option>M-Pesa Paybill</option>
                        <option>Bank Transfer</option>
                    </select>
                    <select
                        value={staffFilter}
                        onChange={(e) => setStaffFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Staff: All</option>
                        <option>M. Akinyi</option>
                        <option>J. Mutua</option>
                    </select>
                    <input
                        type="date"
                        defaultValue="2026-12-01"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                        type="date"
                        defaultValue="2026-12-26"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                </div>
            </section>

            {/* Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-4 py-3">Date &amp; Time</th>
                                <th className="px-4 py-3">Ref</th>
                                <th className="px-4 py-3">Member</th>
                                <th className="px-4 py-3">Account / Loan</th>
                                <th className="px-4 py-3">Type</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3">Channel</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3">Recorded By</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filtered.map((tx) => (
                                <tr
                                    key={tx.ref}
                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                >
                                    <td className="px-4 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                        {tx.date}
                                    </td>
                                    <td className="px-4 py-3.5 font-semibold text-[#0F294A] tabular-nums whitespace-nowrap dark:text-white">
                                        {tx.ref}
                                    </td>
                                    <td className="px-4 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                        {tx.member}
                                    </td>
                                    <td className="px-4 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                        {tx.account}
                                    </td>
                                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                                        {tx.type}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-semibold text-[#0F294A] tabular-nums whitespace-nowrap dark:text-white">
                                        {tx.amount}
                                    </td>
                                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">
                                        {tx.channel}
                                    </td>
                                    <td className="px-4 py-3.5">
                                        <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tx.status === "Posted"
                                                    ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                    : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                }`}
                                        >
                                            {tx.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap dark:text-slate-400">
                                        {tx.staff}
                                    </td>
                                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                        <Link
                                            to={tx.actionTo}
                                            className="font-semibold text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                                        >
                                            {tx.action}
                                        </Link>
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