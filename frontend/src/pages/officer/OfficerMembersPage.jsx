import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, Users } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const MEMBERS = [
    {
        id: "UTM-01042",
        name: "Grace Wanjiku Mwangi",
        route: "Route 105",
        vehicles: "KDA 482B, KDB 910F",
        savings: 485200,
        shares: 120000,
        activeLoan: "LN-2025-0284 (KSh 142,800)",
        arrears: 0,
        appRef: "APP-2026-0891",
    },
    {
        id: "UTM-00819",
        name: "Samuel Njoroge",
        route: "Route 105",
        vehicles: "KDC 314A",
        savings: 310000,
        shares: 100000,
        activeLoan: "None",
        arrears: 0,
        appRef: "APP-2026-0885",
    },
    {
        id: "UTM-01105",
        name: "Beatrice Muthoni",
        route: "Route 105",
        vehicles: "KDD 208H",
        savings: 195400,
        shares: 65000,
        activeLoan: "LN-2025-0312 (KSh 64,000)",
        arrears: 0,
        appRef: "APP-2026-0874",
    },
    {
        id: "UTM-00974",
        name: "Josephat Ochieng",
        route: "Kikuyu Branch",
        vehicles: "KDB 774M",
        savings: 142000,
        shares: 50000,
        activeLoan: "LN-2025-0190 (KSh 38,500)",
        arrears: 8500,
        appRef: "APP-2026-0869",
    },
];

export default function OfficerMembersPage() {
    const [query, setQuery] = useState("");
    const q = query.trim().toLowerCase();
    const rows = MEMBERS.filter(
        (m) =>
            !q ||
            m.name.toLowerCase().includes(q) ||
            m.id.toLowerCase().includes(q) ||
            m.vehicles.toLowerCase().includes(q)
    );

    return (
        <OfficerLayout
            title="Member Search"
            icon={Users}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Member Search", path: "/officer/members" },
            ]}
            subtitle="Restricted to member records relevant to assigned loan appraisals."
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
                            placeholder="Search member no, name, or vehicle plate..."
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                        />
                    </div>
                </div>

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Route & Vehicles</th>
                                    <th className="px-4 py-3 font-semibold text-right">Savings</th>
                                    <th className="px-4 py-3 font-semibold text-right">Shares</th>
                                    <th className="px-4 py-3 font-semibold">Active Loan</th>
                                    <th className="px-4 py-3 font-semibold text-right">Arrears</th>
                                    <th className="px-4 py-3 font-semibold text-right">Appraisal</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {rows.map((m) => (
                                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-[#0F294A] dark:text-white">{m.name}</p>
                                            <p className="text-[11px] text-slate-500 tabular-nums">{m.id}</p>
                                        </td>
                                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                            <p>{m.route}</p>
                                            <p className="text-[11px] text-slate-500 tabular-nums">{m.vehicles}</p>
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                            KSh {m.savings.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                            KSh {m.shares.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{m.activeLoan}</td>
                                        <td
                                            className={`px-4 py-3 text-right font-semibold tabular-nums ${m.arrears > 0
                                                    ? "text-[#BF0715] dark:text-red-400"
                                                    : "text-[#006D30] dark:text-green-400"
                                                }`}
                                        >
                                            KSh {m.arrears.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <Link
                                                to={`/officer/applications/${m.appRef}`}
                                                className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline tabular-nums"
                                            >
                                                {m.appRef}
                                            </Link>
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