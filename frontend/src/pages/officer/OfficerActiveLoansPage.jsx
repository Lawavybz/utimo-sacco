import { useState } from "react";
import { Search, Wallet } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const ACTIVE_LOANS = [
    { id: "LN-2025-0284", member: "Grace Wanjiku", memberId: "UTM-01042", product: "Development Loan", balance: 142800, due: "05 Jan 2027", status: "Current" },
    { id: "LN-2025-0312", member: "Beatrice Muthoni", memberId: "UTM-01105", product: "PSV Insurance", balance: 64000, due: "08 Jan 2027", status: "Current" },
    { id: "LN-2025-0190", member: "Josephat Ochieng", memberId: "UTM-00974", product: "Vehicle Repair", balance: 38500, due: "15 Dec 2026", status: "Overdue" },
    { id: "LN-2025-0144", member: "Peter Kamau", memberId: "UTM-00642", product: "Development Loan", balance: 215000, due: "12 Jan 2027", status: "Current" },
];

export default function OfficerActiveLoansPage() {
    const [query, setQuery] = useState("");
    const q = query.trim().toLowerCase();
    const rows = ACTIVE_LOANS.filter(
        (l) =>
            !q ||
            l.id.toLowerCase().includes(q) ||
            l.member.toLowerCase().includes(q) ||
            l.memberId.toLowerCase().includes(q)
    );

    return (
        <OfficerLayout
            title="Active Loans"
            icon={Wallet}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Active Loans", path: "/officer/active-loans" },
            ]}
            subtitle="Read-only lookup of active loans for exposure verification."
            onSearch={setQuery}
        >
            <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
                    <div className="relative max-w-md">
                        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search loan ID, member no, or name..."
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                        />
                    </div>
                </div>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Loan ID</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Product</th>
                                    <th className="px-4 py-3 font-semibold text-right">Balance</th>
                                    <th className="px-4 py-3 font-semibold">Next Due</th>
                                    <th className="px-4 py-3 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {rows.map((l) => (
                                    <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                        <td className="px-4 py-3 font-bold tabular-nums text-[#0F294A] dark:text-white">{l.id}</td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium text-[#0F294A] dark:text-white">{l.member}</p>
                                            <p className="text-[11px] text-slate-500 tabular-nums">{l.memberId}</p>
                                        </td>
                                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{l.product}</td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            KSh {l.balance.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{l.due}</td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${l.status === "Current"
                                                        ? "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300"
                                                        : "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300"
                                                    }`}
                                            >
                                                {l.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </OfficerLayout>
    );
}