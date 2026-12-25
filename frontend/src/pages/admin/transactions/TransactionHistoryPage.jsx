import { useMemo, useState } from "react";
import { Download, History, Search } from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const TRANSACTIONS = [
    { txId: "TXN-90412", date: "25 Dec 2026, 10:42", type: "Loan Repayment", member: "Grace Wanjiku Mwangi", channel: "Check-off Payroll", amount: 21180, direction: "in", status: "Completed" },
    { txId: "TXN-90411", date: "24 Dec 2026, 16:05", type: "Savings Deposit", member: "Amina Hassan Mohamed", channel: "M-Pesa Paybill", amount: 25000, direction: "in", status: "Completed" },
    { txId: "TXN-90410", date: "24 Dec 2026, 12:18", type: "Savings Withdrawal", member: "Peter Kamau Njoroge", channel: "M-Pesa", amount: 40000, direction: "out", status: "Completed" },
    { txId: "TXN-90409", date: "23 Dec 2026, 15:30", type: "Share Purchase", member: "David Ochieng Otieno", channel: "Bank Transfer", amount: 15000, direction: "in", status: "Completed" },
    { txId: "TXN-90408", date: "22 Dec 2026, 09:14", type: "Loan Repayment", member: "Lucy Wambui Kariuki", channel: "Bank Transfer", amount: 13400, direction: "in", status: "Reversed" },
];

const STATUS_CLASS = {
    Completed:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    Reversed:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function TransactionHistoryPage() {
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All Types");

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return TRANSACTIONS.filter((tx) => {
            const matchQ =
                !q ||
                tx.txId.toLowerCase().includes(q) ||
                tx.member.toLowerCase().includes(q) ||
                tx.channel.toLowerCase().includes(q);
            const matchType = typeFilter === "All Types" || tx.type === typeFilter;
            return matchQ && matchType;
        });
    }, [search, typeFilter]);

    return (
        <StaffLayout
            title="Transaction History"
            icon={History}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Transactions", path: "/admin/transactions/history" },
                { label: "Transaction History" },
            ]}
            subtitle="Full chronological ledger of deposits, withdrawals, repayments, and share transactions"
            headerActions={
                <button
                    type="button"
                    onClick={() => window.alert("Exported transaction ledger to CSV.")}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Export Ledger
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search ID, member, or channel..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option>All Types</option>
                        <option>Savings Deposit</option>
                        <option>Loan Repayment</option>
                        <option>Savings Withdrawal</option>
                        <option>Share Purchase</option>
                    </select>
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">TXN ID</th>
                                    <th className="px-5 py-3.5">Date</th>
                                    <th className="px-5 py-3.5">Type</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Channel</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                    <th className="px-5 py-3.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((tx) => (
                                    <tr
                                        key={tx.txId}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {tx.txId}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                            {tx.date}
                                        </td>
                                        <td className="px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                            {tx.type}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {tx.member}
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {tx.channel}
                                        </td>
                                        <td
                                            className={`tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold ${tx.direction === "in"
                                                    ? "text-[#006D30] dark:text-emerald-400"
                                                    : "text-[#BF0715] dark:text-rose-400"
                                                }`}
                                        >
                                            {tx.direction === "in" ? "+" : "-"} {formatKsh(tx.amount)}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[tx.status]
                                                    }`}
                                            >
                                                {tx.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}