import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const RUNS = [
    { ref: "APP-2026-0891", member: "Grace Wanjiku", pd: "11.4%", tier: "Low-Moderate", model: "Utimo-PD-v2.4.1", quality: "Incomplete", status: "Complete" },
    { ref: "APP-2026-0885", member: "Samuel Njoroge", pd: "9.2%", tier: "Low", model: "Utimo-PD-v2.4.1", quality: "Complete", status: "Complete" },
    { ref: "APP-2026-0874", member: "Beatrice Muthoni", pd: "18.6%", tier: "Moderate", model: "Utimo-PD-v2.4.1", quality: "Stale", status: "Stale" },
    { ref: "APP-2026-0869", member: "Josephat Ochieng", pd: "—", tier: "—", model: "Utimo-PD-v2.4.1", quality: "Unavailable", status: "Failed" },
];

export default function OfficerRiskListPage() {
    return (
        <OfficerLayout
            title="Risk Assessments"
            icon={ShieldAlert}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Risk Assessments", path: "/officer/risk-assessments" },
            ]}
            subtitle="Monitor ML scoring runs, stale inputs, and failed assessments."
        >
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] text-left text-xs">
                        <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                            <tr>
                                <th className="px-4 py-3 font-semibold">Application</th>
                                <th className="px-4 py-3 font-semibold">Member</th>
                                <th className="px-4 py-3 font-semibold">Estimated PD</th>
                                <th className="px-4 py-3 font-semibold">Tier</th>
                                <th className="px-4 py-3 font-semibold">Model</th>
                                <th className="px-4 py-3 font-semibold">Status</th>
                                <th className="px-4 py-3 font-semibold text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {RUNS.map((r) => (
                                <tr key={r.ref} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                    <td className="px-4 py-3 font-bold tabular-nums text-[#0F294A] dark:text-white">{r.ref}</td>
                                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{r.member}</td>
                                    <td className="px-4 py-3 font-bold tabular-nums text-[#0F294A] dark:text-white">{r.pd}</td>
                                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.tier}</td>
                                    <td className="px-4 py-3 tabular-nums text-slate-500">{r.model}</td>
                                    <td className="px-4 py-3">
                                        <span
                                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${r.status === "Complete"
                                                    ? "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300"
                                                    : r.status === "Stale"
                                                        ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300"
                                                        : "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300"
                                                }`}
                                        >
                                            {r.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <Link
                                            to={`/officer/applications/${r.ref}/risk`}
                                            className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                        >
                                            Open
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </OfficerLayout>
    );
}