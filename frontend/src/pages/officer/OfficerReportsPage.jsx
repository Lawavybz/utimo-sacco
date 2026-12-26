import { BarChart3, Printer } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const REPORTS = [
    { title: "Assigned Application Pipeline", metric: "12 Applications", detail: "5 awaiting review · 3 waiting for member info · 2 drafts · 2 in committee." },
    { title: "Completed Appraisals & Outcomes", metric: "18 This Month", detail: "12 approved · 4 adjusted · 2 declined by Credit Committee." },
    { title: "Risk Assessment Run Summary", metric: "Utimo-PD-v2.4.1", detail: "1 stale input alert · 1 failed scoring timeout requiring retry or manual review." },
    { title: "Route 105 Portfolio Snapshot", metric: "KSh 460,300", detail: "Active exposure across assigned borrowers; 1 account flagged in arrears." },
];

export default function OfficerReportsPage() {
    return (
        <OfficerLayout
            title="Reports"
            icon={BarChart3}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Reports", path: "/officer/reports" },
            ]}
            subtitle="Permitted lending pipeline and appraisal summary reports."
            headerActions={
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 print:hidden"
                >
                    <Printer className="h-3.5 w-3.5" />
                    Print Summary
                </button>
            }
        >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {REPORTS.map((r) => (
                    <section
                        key={r.title}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2"
                    >
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">{r.title}</h2>
                        <p className="text-xl font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                            {r.metric}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{r.detail}</p>
                    </section>
                ))}
            </div>
        </OfficerLayout>
    );
}