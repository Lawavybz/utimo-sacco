import { NavLink } from "react-router-dom";
import {
    FileText,
    Activity,
    Gavel,
    History,
} from "lucide-react";

export default function CommitteeCaseTabs({ caseId = "APP-2026-0852" }) {
    const tabs = [
        {
            label: "Case Summary, History & Appraisal",
            to: `/committee/cases/${caseId}`,
            end: true,
            icon: FileText,
        },
        {
            label: "Risk Assessment Summary",
            to: `/committee/cases/${caseId}/risk`,
            icon: Activity,
        },
        {
            label: "Record Decision",
            to: `/committee/cases/${caseId}/decision`,
            icon: Gavel,
        },
        {
            label: "Decision History",
            to: `/committee/history`,
            icon: History,
        },
    ];

    return (
        <div className="mb-6 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
            <nav
                className="flex min-w-max gap-1"
                aria-label="Committee case workspace tabs"
            >
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    return (
                        <NavLink
                            key={tab.to}
                            to={tab.to}
                            end={tab.end}
                            className={({ isActive }) =>
                                `inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${isActive
                                    ? "border-[#1D5BB8] text-[#1D5BB8] dark:border-blue-400 dark:text-blue-400"
                                    : "border-transparent text-slate-600 hover:text-[#0F294A] hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:border-slate-600"
                                }`
                            }
                        >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span>{tab.label}</span>
                        </NavLink>
                    );
                })}
            </nav>
        </div>
    );
}