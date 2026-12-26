import { useParams } from "react-router-dom";
import { Clock, History } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";

const ACTIVITY_EVENTS = [
    {
        title: "Risk Assessment Refreshed",
        time: "26 Dec 2026, 08:14",
        detail:
            "Requested by Daniel Kiprop (CR-014). Model Utimo-PD-v2.4.1 returned 11.4% (Low-Moderate).",
    },
    {
        title: "Appraisal Draft Updated",
        time: "25 Dec 2026, 15:20",
        detail:
            "Daniel Kiprop recorded policy notes and proposed KSh 420,000 adjustment.",
    },
    {
        title: "Document Review Completed",
        time: "24 Dec 2026, 11:45",
        detail:
            "Bank statement and repair quote verified; Guarantor #2 consent flagged as missing.",
    },
    {
        title: "Assigned to Credit Officer",
        time: "23 Dec 2026, 16:05",
        detail:
            "Application APP-2026-0891 assigned to Daniel Kiprop (Route 105 Desk).",
    },
];

const ASSESSMENT_HISTORY = [
    { time: "26 Dec 2026, 08:14", model: "v2.4.1", tier: "Low-Moderate (11.4%)", status: "Current" },
    { time: "24 Dec 2026, 10:02", model: "v2.4.1", tier: "Low-Moderate (12.1%)", status: "Historical" },
    { time: "23 Dec 2026, 16:08", model: "v2.4.1", tier: "—", status: "Failed" },
];

export default function OfficerActivityHistoryPage() {
    const { id = "APP-2026-0891" } = useParams();

    return (
        <OfficerLayout
            title="Activity & Assessment History"
            icon={History}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: id, path: `/officer/applications/${id}` },
                { label: "Activity History", path: `/officer/applications/${id}/history` },
            ]}
        >
            <div className="space-y-5">
                <OfficerAppTabs appId={id} />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Chronological Timeline */}
                    <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Chronological Application Activity
                        </h2>
                        <div className="space-y-3">
                            {ACTIVITY_EVENTS.map((ev) => (
                                <div
                                    key={ev.time}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/40 p-4 space-y-1"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-xs font-bold text-[#0F294A] dark:text-white">
                                            {ev.title}
                                        </p>
                                        <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                            <Clock className="h-3 w-3" />
                                            {ev.time}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                        {ev.detail}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Assessment Run History */}
                    <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden h-fit">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Assessment Run History
                            </h2>
                            <span className="rounded-full bg-[#F1F5F9] dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-[#334155] dark:text-slate-300">
                                Read-Only Audit
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[380px] text-left text-xs">
                                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">Timestamp</th>
                                        <th className="px-4 py-3 font-semibold">Model</th>
                                        <th className="px-4 py-3 font-semibold">Risk Tier</th>
                                        <th className="px-4 py-3 font-semibold">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {ASSESSMENT_HISTORY.map((row) => (
                                        <tr key={row.time}>
                                            <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                                {row.time}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums font-medium text-[#0F294A] dark:text-white">
                                                {row.model}
                                            </td>
                                            <td className="px-4 py-3 font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                {row.tier}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${row.status === "Current"
                                                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300"
                                                            : row.status === "Failed"
                                                                ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300"
                                                                : "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300"
                                                        }`}
                                                >
                                                    {row.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>
        </OfficerLayout>
    );
}