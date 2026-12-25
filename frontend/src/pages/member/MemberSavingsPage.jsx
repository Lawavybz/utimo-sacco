import { useMemo, useState } from "react";
import { Info, PiggyBank, Receipt, Search, Wallet, X } from "lucide-react";
import MemberLayout from "../../components/MemberLayout";

const TRANSACTIONS = [
    {
        ref: "TXN-88412",
        date: "23 Dec 2026, 16:40",
        type: "Daily Contribution",
        account: "Normal Savings",
        vehicle: "KDA 482B",
        channel: "M-Pesa Paybill",
        amount: 2500,
        direction: "in",
        status: "Posted",
    },
    {
        ref: "TXN-88190",
        date: "21 Dec 2026, 17:15",
        type: "Daily Contribution",
        account: "Normal Savings",
        vehicle: "KDB 910F",
        channel: "M-Pesa Paybill",
        amount: 2500,
        direction: "in",
        status: "Posted",
    },
    {
        ref: "TXN-87904",
        date: "18 Dec 2026, 15:22",
        type: "Daily Contribution",
        account: "Normal Savings",
        vehicle: "KDA 482B",
        channel: "Stage Clerk",
        amount: 2000,
        direction: "in",
        status: "Posted",
    },
    {
        ref: "TXN-87411",
        date: "15 Dec 2026, 11:05",
        type: "Share Purchase",
        account: "Share Capital",
        vehicle: "—",
        channel: "Bank Transfer",
        amount: 10000,
        direction: "in",
        status: "Posted",
    },
    {
        ref: "TXN-86504",
        date: "05 Dec 2026, 09:30",
        type: "Loan Repayment",
        account: "Loan LN-2025-0284",
        vehicle: "—",
        channel: "M-Pesa Paybill",
        amount: 14500,
        direction: "out",
        status: "Posted",
    },
    {
        ref: "TXN-86112",
        date: "01 Dec 2026, 14:10",
        type: "Withdrawal",
        account: "Normal Savings",
        vehicle: "—",
        channel: "M-Pesa",
        amount: 12000,
        direction: "out",
        status: "Posted",
    },
];

const formatKsh = (v) => `KSh ${v.toLocaleString("en-KE")}`;

export default function MemberSavingsPage() {
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All Types");
    const [selectedTx, setSelectedTx] = useState(null);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return TRANSACTIONS.filter((t) => {
            const matchQ =
                !q ||
                t.ref.toLowerCase().includes(q) ||
                t.type.toLowerCase().includes(q) ||
                t.vehicle.toLowerCase().includes(q);
            const matchType = typeFilter === "All Types" || t.type === typeFilter;
            return matchQ && matchType;
        });
    }, [search, typeFilter]);

    return (
        <MemberLayout
            title="My Savings & Shares"
            icon={PiggyBank}
            breadcrumbs={[
                { label: "Home", path: "/member" },
                { label: "My Savings & Shares" },
            ]}
            subtitle="Read-only balances and recorded transaction history as of 25 Dec 2026, 10:42"
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* Account Summary Cards */}
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                    Normal Savings Account (SAV-1042-01)
                                </p>
                                <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] sm:text-3xl dark:text-white">
                                    KSh 485,200
                                </p>
                                <p className="mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                    Active · Updated 25 Dec 2026, 10:42
                                </p>
                            </div>
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                                <PiggyBank className="h-5 w-5" />
                            </div>
                        </div>
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                    Share Capital (Non-Withdrawable)
                                </p>
                                <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] sm:text-3xl dark:text-white">
                                    KSh 120,000
                                </p>
                                <p className="tabular-nums mt-1 text-xs text-[#475569] dark:text-[#95ACD4]">
                                    1,200 shares @ KSh 100 · Updated 25 Dec 2026
                                </p>
                            </div>
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]">
                                <Wallet className="h-5 w-5" />
                            </div>
                        </div>
                    </div>
                </section>

                {/* Read-Only Notice */}
                <div className="flex items-start gap-2.5 rounded-xl border border-[#1D5BB8]/25 bg-[#E6F0FA] p-3.5 text-xs text-[#002E6A] sm:text-[13px] dark:border-[#60A5FA]/30 dark:bg-[#183152] dark:text-[#EBF1FF]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    <p>
                        Balances and entries below are read-only posted records updated by
                        Utimo SACCO staff or approved payment channels. If a contribution is
                        missing or incorrect, contact the SACCO office from{" "}
                        <strong className="font-semibold">Help &amp; Support</strong>.
                    </p>
                </div>

                {/* Search & Filter */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search ref, type, or vehicle..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option>All Types</option>
                        <option>Daily Contribution</option>
                        <option>Share Purchase</option>
                        <option>Loan Repayment</option>
                        <option>Withdrawal</option>
                    </select>
                </div>

                {/* Transaction History Table */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Date &amp; Time</th>
                                    <th className="px-5 py-3.5">Type &amp; Account</th>
                                    <th className="px-5 py-3.5">Vehicle</th>
                                    <th className="px-5 py-3.5">Reference</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                    <th className="px-5 py-3.5 text-right">Receipt</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((tx) => (
                                    <tr
                                        key={tx.ref}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                            {tx.date}
                                        </td>
                                        <td className="px-5 py-4">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                                {tx.type}
                                            </p>
                                            <p className="text-xs text-[#475569] dark:text-[#95ACD4]">
                                                {tx.account}
                                            </p>
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {tx.vehicle}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-medium text-[#1D5BB8] dark:text-[#60A5FA]">
                                            {tx.ref}
                                        </td>
                                        <td
                                            className={`tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold ${tx.direction === "in"
                                                    ? "text-[#006D30] dark:text-emerald-400"
                                                    : "text-[#0F294A] dark:text-white"
                                                }`}
                                        >
                                            {tx.direction === "in" ? "+" : "-"}{" "}
                                            {formatKsh(tx.amount)}
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-4 text-right">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedTx(tx)}
                                                className="inline-flex items-center gap-1 font-medium text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                            >
                                                <Receipt className="h-3.5 w-3.5" />
                                                View
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {/* Receipt Modal */}
            {selectedTx && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
                    <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E3A5F]">
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1D5BB8] dark:text-[#60A5FA]">
                                    Posted Receipt
                                </p>
                                <h3 className="tabular-nums text-base font-bold text-[#0F294A] dark:text-white">
                                    {selectedTx.ref}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedTx(null)}
                                className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#95ACD4] dark:hover:bg-[#183152]"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <dl className="mt-4 space-y-2.5 text-xs sm:text-sm">
                            <div className="flex justify-between">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Date</dt>
                                <dd className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                    {selectedTx.date}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Type</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {selectedTx.type}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Account</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {selectedTx.account}
                                </dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-[#475569] dark:text-[#95ACD4]">Channel</dt>
                                <dd className="font-medium text-[#0F294A] dark:text-white">
                                    {selectedTx.channel}
                                </dd>
                            </div>
                            <div className="flex justify-between border-t border-[#E2E8F0] pt-3 dark:border-[#1E3A5F]">
                                <dt className="font-semibold text-[#0F294A] dark:text-white">
                                    Amount
                                </dt>
                                <dd className="tabular-nums text-base font-bold text-[#0F294A] dark:text-white">
                                    {formatKsh(selectedTx.amount)}
                                </dd>
                            </div>
                        </dl>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-medium text-white hover:bg-[#004395]"
                            >
                                Print Receipt
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </MemberLayout>
    );
}