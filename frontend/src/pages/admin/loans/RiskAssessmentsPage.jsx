import { useState } from "react";
import { Link } from "react-router-dom";
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Search,
    ShieldAlert,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";

const ASSESSMENTS = [
    {
        appRef: "APP-2026-0891",
        member: "Grace Wanjiku Mwangi",
        probability: "14.2%",
        tier: "Low Risk",
        topDriver: "34-mo savings streak",
        model: "Utimo-PD v2.4",
        date: "25 Dec 2026, 08:15",
    },
    {
        appRef: "APP-2026-0887",
        member: "David Ochieng Otieno",
        probability: "28.6%",
        tier: "Moderate Risk",
        topDriver: "Seasonal Q1 revenue dip",
        model: "Utimo-PD v2.4",
        date: "24 Dec 2026, 15:40",
    },
    {
        appRef: "APP-2026-0881",
        member: "Joseph Kipchoge Ruto",
        probability: "41.8%",
        tier: "Elevated Risk",
        topDriver: "High DTI ratio (39%)",
        model: "Utimo-PD v2.4",
        date: "24 Dec 2026, 11:05",
    },
    {
        appRef: "APP-2026-0885",
        member: "Beatrice Muthoni Karanja",
        probability: "11.4%",
        tier: "Low Risk",
        topDriver: "Strong collateral cover",
        model: "Utimo-PD v2.4",
        date: "23 Dec 2026, 16:22",
    },
    {
        appRef: "APP-2026-0876",
        member: "Mary Njambi Waweru",
        probability: "9.8%",
        tier: "Low Risk",
        topDriver: "Zero arrears history",
        model: "Utimo-PD v2.4",
        date: "22 Dec 2026, 10:12",
    },
];

const TIER_BADGE = {
    "Low Risk":
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    "Moderate Risk":
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    "Elevated Risk":
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
};

export default function RiskAssessmentsPage() {
    const [search, setSearch] = useState("");
    const [tierFilter, setTierFilter] = useState("All Tiers");

    const filtered = ASSESSMENTS.filter((row) => {
        const q = search.trim().toLowerCase();
        const matchQ =
            !q ||
            row.appRef.toLowerCase().includes(q) ||
            row.member.toLowerCase().includes(q);
        const matchTier = tierFilter === "All Tiers" || row.tier === tierFilter;
        return matchQ && matchTier;
    });

    return (
        <StaffLayout
            title="Risk Assessments"
            icon={Activity}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Loans", path: "/admin/loans/applications" },
                { label: "Risk Assessments" },
            ]}
            subtitle="Staff-only ML default probability estimates and SHAP explanations (decision support only)"
            onSearch={setSearch}
        >
            <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Low Risk Estimates
                            </p>
                            <CheckCircle2 className="h-4 w-4 text-[#006D30]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                            62%
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Moderate Risk Estimates
                            </p>
                            <AlertTriangle className="h-4 w-4 text-[#9B4500]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#0F294A] dark:text-white">
                            26%
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-[#475569] dark:text-[#95ACD4]">
                                Elevated Risk Estimates
                            </p>
                            <ShieldAlert className="h-4 w-4 text-[#BF0715]" />
                        </div>
                        <p className="tabular-nums mt-2 text-2xl font-bold text-[#BF0715] dark:text-rose-400">
                            12%
                        </p>
                    </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search application or member..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>

                    <select
                        value={tierFilter}
                        onChange={(e) => setTierFilter(e.target.value)}
                        className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                    >
                        <option>All Tiers</option>
                        <option>Low Risk</option>
                        <option>Moderate Risk</option>
                        <option>Elevated Risk</option>
                    </select>
                </div>

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">Application</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5 text-right">Est. PD</th>
                                    <th className="px-5 py-3.5">Risk Tier</th>
                                    <th className="px-5 py-3.5">Top SHAP Driver</th>
                                    <th className="px-5 py-3.5">Model / Date</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {filtered.map((row) => (
                                    <tr
                                        key={row.appRef}
                                        className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                    >
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                            <Link to="/admin/loans/appraisal" className="hover:underline">
                                                {row.appRef}
                                            </Link>
                                        </td>
                                        <td className="px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                            {row.member}
                                        </td>
                                        <td className="tabular-nums px-5 py-4 text-right font-bold text-[#0F294A] dark:text-white">
                                            {row.probability}
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TIER_BADGE[row.tier]
                                                    }`}
                                            >
                                                {row.tier}
                                            </span>
                                        </td>
                                        <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                            {row.topDriver}
                                        </td>
                                        <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                            <p className="font-medium text-[#0F294A] dark:text-white">
                                                {row.model}
                                            </p>
                                            <p className="text-[11px]">{row.date}</p>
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